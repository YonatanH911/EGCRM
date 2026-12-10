import LeadEditor from '@/components/LeadEditor';

export default async function EditLeadPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <LeadEditor key={id} leadId={id} />;
}
