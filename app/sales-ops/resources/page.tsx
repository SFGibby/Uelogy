import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import ResourceFrame from '../../../components/sales-ops/ResourceFrame';

export const dynamic = 'force-dynamic';

export default async function ResourcesPage() {
  return (
    <>
      <PrimaryNav />
      <ResourceFrame />
    </>
  );
}
