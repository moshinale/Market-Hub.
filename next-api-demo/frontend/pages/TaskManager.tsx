"use client";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import { useAppForm, useFormProps } from "@/frontend/components/form";
import { apiRequest } from "@/frontend/data/api-client";
import { tasksQuery } from "@/frontend/data/queries";
import { getFieldErrors } from "@/frontend/utils/form-errors";
import { taskSchema } from "@/shared/task-input";
import type { TaskSummary } from "@/shared/types/api";

// The page checks who is signed in on the server before it shows this component.
export default function TaskManager({ heading, showOrders = false }: { heading: string; showOrders?: boolean }) {
  const queryClient = useQueryClient();
  const { logout } = useAuth();
  const { data: tasks = [], error } = useQuery(tasksQuery);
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

  const form = useAppForm({
    defaultValues: { title: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(taskSchema, value) },
    onSubmit: async ({ value, formApi }) => {
      const added = await change.mutateAsync({ method: "POST", body: value, done: "Task added." }).catch(() => null);
      if (added) formApi.reset();
    },
  });
  const formProps = useFormProps(form);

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
      <form className="taskForm" {...formProps}>
        <form.AppField name="title">{(field) => <field.TextField label={<span className="srOnly">Task title</span>} placeholder="Write a task" maxLength={120} />}</form.AppField>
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
