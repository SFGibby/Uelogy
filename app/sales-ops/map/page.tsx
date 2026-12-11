import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import OpsMap from '../../../components/sales-ops/map/OpsMap';

export const dynamic = 'force-dynamic';

export default async function MapPage() {

  return (
    <>
      <PrimaryNav />
      <OpsMap />
    </>
  );
}
