"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import CharacterForm from '@/components/CharacterForm';

export default function CreateCharacterPage() {
  const { user, isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      router.push('/');
    } else if (isLoaded && isSignedIn) {
      setLoading(false);
    }
  }, [isLoaded, isSignedIn, router]);

  if (loading) {
    return (
      <div className="pageLoading"><div className="loadingOrb" aria-hidden="true" /><p>Preparing the studio…</p>
      </div>
    );
  }

  return (
    <div className="formPage">
      <span className="eyebrow">Character studio</span>
      <h1 className="formPageTitle">Give them a world to come from.</h1>
      <p className="formPageIntro">Start with a few details. The rest can unfold between messages.</p>
      <CharacterForm clerkId={user?.id} />
    </div>
  );
}
