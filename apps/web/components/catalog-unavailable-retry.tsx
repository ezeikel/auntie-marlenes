'use client';

import { useRouter } from 'next/navigation';

type CatalogUnavailableRetryProps = {
  label: string;
};

const CatalogUnavailableRetry = ({ label }: CatalogUnavailableRetryProps) => {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className="inline-flex items-center justify-center rounded-md bg-sage-green px-6 py-3 text-sm font-bold text-white hover:bg-sage-green/90 transition-colors"
    >
      {label}
    </button>
  );
};

export default CatalogUnavailableRetry;
