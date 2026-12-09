import LoadingWidget from "@/components/shared/LoadingWidget";

export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-300 flex-1 items-center justify-center px-4 py-20 sm:px-6 md:px-8">
      <LoadingWidget
        title="Loading Page..."
        subtitle="Fetching latest market data"
      />
    </main>
  );
}
