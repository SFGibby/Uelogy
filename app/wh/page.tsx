import ComingSoon from '../../components/site/ComingSoon';

export const metadata = { title: 'WH · Coming Soon' };

export default function Page() {
  return <ComingSoon name="WH" tagline={"Welcome Home Utah: Cameron's assisted living sites."} palette={{ accent: '#b07a8a', bright: '#c08098', muted: '#886070', glow: '#0e0808', deep: '#060405', panel: '#0a0608', edge: '#4a2030' }} />;
}
