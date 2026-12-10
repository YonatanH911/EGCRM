import OpportunityEditor from '@/components/OpportunityEditor';

export default async function EditOpportunityPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <OpportunityEditor key={id} opportunityId={id} />;
}
