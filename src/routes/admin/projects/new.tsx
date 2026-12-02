import { createFileRoute } from "@tanstack/react-router";
import { PageHead } from "@/components/ui-bits";
import { ProjectForm } from "@/components/project-form";

export const Route = createFileRoute("/admin/projects/new")({ component: NewProject });

function NewProject() {
  return (<>
    <PageHead kicker="New project" title="Add a project" sub="Enter what's on the award notice. You can post progress updates with photos once it's saved." />
    <ProjectForm />
  </>);
}
