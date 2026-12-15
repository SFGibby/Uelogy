import ComingSoon from '../../components/site/ComingSoon';

export const metadata = { title: 'RSU · Coming Soon' };

export default function Page() {
  return <ComingSoon name="RSU" tagline={"Ride Southern Utah: race ops and event site."} palette={{ accent: '#c4622d', bright: '#e07040', muted: '#a05030', glow: '#0d0804', deep: '#060402', panel: '#0a0602', edge: '#4a2010' }} />;
}
