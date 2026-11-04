"use client";

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';
import Image from 'next/image';
import api from '@/services/api';
import styles from '../characters.module.css';

export default function CharacterDetailsPage() {
  const { characterId } = useParams();
  const { user, isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [character, setCharacter] = useState(null);
  const [error, setError] = useState(null);

  const fetchCharacter = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.getCharacter(characterId, user?.id);
      setCharacter(response.character);
    } catch (err) {
      console.error('Error fetching character:', err);
      setError('Failed to load character. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [characterId, user?.id]);

  useEffect(() => {
    if (isLoaded && !isSignedIn) router.push('/');
    else if (isLoaded && isSignedIn && characterId && user) fetchCharacter();
  }, [isLoaded, isSignedIn, characterId, user, router, fetchCharacter]);

  if (!isLoaded || loading) return <div className="pageLoading"><div className="loadingOrb" aria-hidden="true" /><p>Loading character…</p></div>;
  if (error || !character) return <div className="pageError"><span className="eyebrow">Character unavailable</span><h1>{error || 'Character not found'}</h1><p>Return to your collection and choose another companion.</p><button onClick={() => router.push('/characters')}>Back to companions</button></div>;

  const emotions = Object.entries(character.personality?.emotions || {});
  const traits = character.personality?.traits || [];
  const scenario = character.scenario || character.personality?.scenario;

  return (
    <div className={styles.detailPage}>
      <div className={styles.detailTopbar}><span className={styles.eyebrow}>Companion profile</span><Link href="/characters" className={styles.backLink}>← All companions</Link></div>
      <section className={styles.detailHero}>
        <div className={styles.detailImageWrap}>
          {character.avatarUrl ? <Image src={character.avatarUrl} alt={character.name} width={520} height={520} className={styles.detailImage} priority /> : <div className={styles.detailFallback}>{character.name.charAt(0).toUpperCase()}</div>}
        </div>
        <div className={styles.detailHeroCopy}>
          <span className={styles.detailStatus}><span /> Fictional adult companion</span>
          <h1>{character.name}</h1>
          <p>{character.description || 'A character with a story still waiting to be written.'}</p>
          <div className={styles.detailActions}><Link href={`/chat/${character._id}`} className={styles.detailPrimary}>Start a conversation <span>→</span></Link><Link href={`/characters/edit/${character._id}`} className={styles.detailSecondary}>Edit profile</Link></div>
          <div className={styles.detailStats}><span>{character.age ? `Age ${character.age}` : 'Age unspecified'}</span><span>{character.conversationCount || 0} conversations</span><span>{character.personality?.profile || 'Original voice'}</span></div>
        </div>
      </section>
      <section className={styles.detailGrid}>
        <div className={styles.detailMainColumn}>
          <div className={styles.detailSection}><span className={styles.eyebrow}>About</span><h2>Their point of view</h2><p className={styles.detailBody}>{character.description || 'No description yet.'}</p></div>
          {scenario && <div className={styles.detailSection}><span className={styles.eyebrow}>Scenario</span><h2>Where the story is now</h2><p className={styles.detailBody}>{scenario}</p></div>}
          {emotions.length > 0 && <div className={styles.detailSection}><span className={styles.eyebrow}>Narrative state</span><h2>How they are feeling</h2><div className={styles.emotionList}>{emotions.map(([emotion, value]) => <div key={emotion} className={styles.emotionItem}><div><span>{emotion}</span><strong>{value}/100</strong></div><div className={styles.emotionTrack}><span style={{ width: `${value}%` }} /></div></div>)}</div></div>}
        </div>
        <aside className={styles.detailAside}>
          <div className={styles.detailSection}><span className={styles.eyebrow}>Personality</span><h2>{character.personality?.profile || 'Original'}</h2><div className={styles.detailTags}>{traits.length ? traits.map(trait => <span key={trait}>{trait}</span>) : <span>Distinctive</span>}</div></div>
          <div className={styles.detailSection}><span className={styles.eyebrow}>Interests</span><div className={styles.detailTags}>{(character.interests || []).map((interest, index) => <span key={`${interest}-${index}`}>{interest}</span>)}</div></div>
          <div className={styles.detailSection}><span className={styles.eyebrow}>Continuity</span><p className={styles.detailMeta}>Created {formatDate(character.createdAt)}</p><p className={styles.detailMeta}>Last updated {formatDate(character.updatedAt)}</p></div>
        </aside>
      </section>
    </div>
  );
}

function formatDate(dateString) {
  if (!dateString) return 'not yet';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(dateString));
}
