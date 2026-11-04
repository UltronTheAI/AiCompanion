import { Suspense } from 'react';
import HomeClient from '@/components/HomeClient';

export default function Home() {
  return (
    <Suspense fallback={
      <div className="pageLoading"><div className="loadingOrb" aria-hidden="true" /><p>Loading your space…</p></div>
    }>
      <HomeClient />
    </Suspense>
  );
}
