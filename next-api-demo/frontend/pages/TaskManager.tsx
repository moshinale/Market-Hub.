"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import { apiRequest } from "@/frontend/data/api-client";
import { tasksQuery } from "@/frontend/data/queries";
import type { TaskSummary } from "@/backend/services/tasks";

// The page checks who is signed in on the server before it shows this component.
export default function TaskManager({ heading, showOrders = false }: { heading: string; showOrders?: boolean }) {
  const queryClient = useQueryClient();
  const { logout } = useAuth();
  const { data: tasks = [], error } = useQuery(tasksQuery);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");

  // One mutation covers adding, renaming, and deleting. Afterwards the list is loaded again.
  const change = useMutation({
    mutationFn: ({ url = "/api/tasks", method, body }: { url?: string; method: "POST" | "PATCH" | "DELETE"; body?: object; done: string }) => apiRequest(url, { method, body }),
    onMutate: () => setMessage(""),
    onError: (problem) => setMessage(problem.message),
    onSuccess: async (_result, { done }) => {
      await queryClient.invalidateQueries(tasksQuery);
      setMessage(done);
    },
  });

  function editTask(task: TaskSummary) {
    const newTitle = window.prompt("Enter the updated task title:", task.title);
    if (newTitle?.trim()) change.mutate({ method: "PATCH", body: { id: task.id, title: newTitle }, done: "Task updated." });
  }

  function deleteTask(id: number) {
    if (window.confirm("Delete this task?")) change.mutate({ url: `/api/tasks?id=${id}`, method: "DELETE", done: "Task deleted." });
  }

  return (
    <main className="panel taskPanel">
      <nav className="siteNav">
        <Link href="/shop">Shop</Link>
        {showOrders && <Link href="/dashboard/staff/orders">Customer orders</Link>}
        <button type="button" onClick={() => void logout()}>Log out</button>
      </nav>
      <h1>{heading}</h1>
      <p>Tasks are saved to the database and scoped to your account.</p>
      <form className="taskForm" onSubmit={(event) => {
        event.preventDefault();
        change.mutate({ method: "POST", body: { title }, done: "Task added." }, { onSuccess: () => setTitle("") });
      }}>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Write a task" aria-label="Task title" maxLength={120} required />
        <button type="submit" disabled={change.isPending}>Add task</button>
      </form>
      <p aria-live="polite">{message || error?.message}</p>
      <ul className="taskList">
        {tasks.map((task) => (
          <li key={task.id}>
            <span>{task.title}</span>
            <button type="button" disabled={change.isPending} onClick={() => editTask(task)}>Edit</button>
            <button type="button" disabled={change.isPending} onClick={() => deleteTask(task.id)}>Delete</button>
          </li>
        ))}
      </ul>
    </main>
  );
}
