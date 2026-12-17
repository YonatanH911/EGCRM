type ListRecordCountProps = {
    noun: string;
    total: number;
    matching: number;
    hasFilters: boolean;
};

export default function ListRecordCount({ noun, total, matching, hasFilters }: ListRecordCountProps) {
    return (
        <p aria-live="polite" className="text-lg text-muted-text">
            {hasFilters ? `${matching} ${noun} that match` : `${total} total ${noun}`}
        </p>
    );
}
