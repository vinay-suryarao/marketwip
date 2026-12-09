import LoadingWidget from "@/components/shared/LoadingWidget";

export default function CompanyAnalyzerLoading() {
  return (
    <main className="mx-auto flex w-full max-w-300 flex-1 flex-col gap-6 px-4 py-12 sm:px-6 md:px-8">
      <div className="mx-auto w-full max-w-md py-10">
        <LoadingWidget
          title="Loading Company Financials..."
          subtitle="Fetching P&L, Balance Sheet, Cash Flow & Documents"
        />
      </div>
    </main>
  );
}
