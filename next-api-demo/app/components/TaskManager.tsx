"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/components/AuthContext";

type Task = {
  id: number;
  title: string;
};

type DashboardRole = "admin" | "staff" | "customer";

type TaskManagerProps = {
  heading: string;
  role?: DashboardRole;
};

export default function TaskManager({ heading, role }: TaskManagerProps) {
  const router = useRouter();
  const { user, status, logout } = useAuth();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("Loading tasks...");
  const authorized = status === "authenticated" && (!role || user?.role === role);

  const loadTasks = useCallback(async () => {
    try {
      const response = await fetch("/api/tasks");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load tasks.");
      }

      setTasks(data.tasks);
      setMessage("");
    } catch {
      setMessage("Could not load tasks. Check that your server is running.");
    }
  }, []);

  useEffect(() => {
    if (status === "unauthenticated" || (status === "authenticated" && role && user?.role !== role)) {
      router.replace("/login");
    }
  }, [role, router, status, user?.role]);

  async function handleLogout() {
    await logout();
  }

  useEffect(() => {
    if (!authorized) return;

    let active = true;
    async function fetchInitialTasks() {
      try {
        const response = await fetch("/api/tasks");
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load tasks.");
        if (active) {
          setTasks(data.tasks);
          setMessage("");
        }
      } catch {
        if (active) setMessage("Could not load tasks. Check that your server is running.");
      }
    }

    void fetchInitialTasks();
    return () => { active = false; };
  }, [authorized]);

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Could not add task.");
        return;
      }

      setTitle("");
      await loadTasks();
      setMessage("Task added.");
    } catch {
      setMessage("Could not add task.");
    }
  }

  async function editTask(task: Task) {
    const newTitle = window.prompt("Enter the updated task title:", task.title);

    if (newTitle === null || newTitle.trim() === "") {
      return;
    }

    try {
      const response = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, title: newTitle }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Could not update task.");
        return;
      }

      await loadTasks();
      setMessage("Task updated.");
    } catch {
      setMessage("Could not update task.");
    }
  }

  async function deleteTask(id: number) {
    if (!window.confirm("Delete this task?")) {
      return;
    }

    try {
      const response = await fetch(`/api/tasks?id=${id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Could not delete task.");
        return;
      }

      await loadTasks();
      setMessage("Task deleted.");
    } catch {
      setMessage("Could not delete task.");
    }
  }

  if (status === "loading" || !authorized) {
    return <main>Checking dashboard access...</main>;
  }

  return (
    <main className="panel taskPanel">
      <nav className="siteNav">
        <a href="/shop">Shop</a>
        {role === "admin" && <a href="/dashboard/admin/products">Products &amp; inventory</a>}
        {(role === "staff" || role === "admin") && <a href="/dashboard/staff/orders">Customer orders</a>}
        <button type="button" onClick={handleLogout}>Log out</button>
      </nav>
      <h1>{heading}</h1>
      <p>Tasks are saved to the database and scoped to your account.</p>
      <form className="taskForm" onSubmit={addTask}>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Write a task"
          aria-label="Task title"
          required
        />
        <button type="submit">Add task</button>
      </form>
      <p aria-live="polite">{message}</p>
      <ul className="taskList">
        {tasks.map((task) => (
          <li key={task.id}>
            <span>{task.title}</span>
            <button type="button" onClick={() => editTask(task)}>Edit</button>
            <button type="button" onClick={() => deleteTask(task.id)}>Delete</button>
          </li>
        ))}
      </ul>
    </main>
  );
}
