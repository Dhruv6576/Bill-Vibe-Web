import { PageHeader } from '@/components/kit';
import { WorkerForm } from '../WorkerForms';
import { getT } from '@/lib/i18n/server';

export default async function NewWorkerPage() {
  const t = await getT();
  return (
    <div className="space-y-4">
      <PageHeader title={t('New worker')} back={{ href: '/workers', label: t('Workers') }} sub={t('Every working day counts as present by itself. You only mark absences, leaving early, overtime.')} />
      <WorkerForm />
    </div>
  );
}
