import { PageHeader } from '@/components/kit';
import { WorkerForm } from '../WorkerForms';

export default function NewWorkerPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="New worker" back={{ href: '/workers', label: 'Workers' }} sub="Every working day counts as present by itself. You only mark absences, leaving early, overtime." />
      <WorkerForm />
    </div>
  );
}
