import { redirect } from 'next/navigation';

export default function LegacyLeadsPage() {
    redirect('/dashboard/opportunities');
}
