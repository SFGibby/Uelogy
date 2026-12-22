// Pullthrough moved to its own standalone page (no Sales Ops menu) so the link
// can be shared on its own. Old links land there.
import { redirect } from 'next/navigation';

export default function OldPullthrough() {
  redirect('/pullthrough');
}
