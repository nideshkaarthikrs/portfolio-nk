import { ProjectStatus, statusLabel } from "@/lib/projects";

const dotClass: Record<ProjectStatus, string> = {
  live: "bg-accent",
  prototype: "bg-accent",
  "in-development": "bg-signal",
  concept: "border border-muted",
};

export function StatusTag({ status }: { status: ProjectStatus }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-ink">
      <span aria-hidden className={`h-2 w-2 rounded-full ${dotClass[status]}`} />
      {statusLabel[status]}
    </span>
  );
}
