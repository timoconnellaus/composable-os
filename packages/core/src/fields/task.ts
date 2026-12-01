// Field registry for Task.
import { defineObject } from "./types.ts";

export const taskObject = defineObject({
  name: "task",
  label: "Task",
  source: "rec_task",
  defaultSort: { field: "dueAt", direction: "asc" },
  // A task is laid out by when it is due (ADR 1051).
  calendar: { date: "dueAt" },
  // Made by hand from Tasks and a record page (ADR 1050); the app's own dialog asks these.
  byHand: { label: "New task", fields: ["title", "dueAt", "assigneeId", "notes"] },
  fields: [
    { name: "id", label: "ID", type: "id", column: "id", filterable: true, sortable: true },
    {
      name: "title",
      label: "Title",
      type: "text",
      column: "title",
      filterable: true,
      sortable: true,
    },
    {
      name: "notes",
      label: "Notes",
      type: "text",
      column: "notes",
      filterable: true,
      sortable: false,
    },
    {
      name: "dueAt",
      label: "Due",
      type: "datetime",
      column: "due_at",
      filterable: true,
      sortable: true,
    },
    {
      name: "status",
      label: "Status",
      type: "enum",
      enumValues: ["open", "done"],
      // A task moves from open to done: a board groups by it (ADR 1051).
      options: { board: true },
      column: "status",
      filterable: true,
      sortable: true,
    },
    {
      name: "completedAt",
      label: "Completed",
      type: "datetime",
      column: "completed_at",
      filterable: true,
      sortable: true,
    },
    {
      name: "assigneeId",
      label: "Assignee",
      type: "id",
      column: "assignee_id",
      filterable: true,
      sortable: false,
    },
    {
      name: "createdBy",
      label: "Created by",
      type: "id",
      column: "created_by",
      filterable: true,
      sortable: false,
    },
    {
      name: "linkedRecordId",
      label: "Linked record",
      type: "id",
      related: { from: "core_task_links r", link: "r.task_id", column: "r.record_id" },
      filterable: true,
      sortable: false,
    },
    {
      name: "createdAt",
      label: "Created",
      type: "datetime",
      column: "created_at",
      filterable: true,
      sortable: true,
    },
    {
      name: "updatedAt",
      label: "Updated",
      type: "datetime",
      column: "updated_at",
      filterable: true,
      sortable: true,
    },
  ],
});
