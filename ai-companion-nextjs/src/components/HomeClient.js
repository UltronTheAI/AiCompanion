'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import useAuth from '@/hooks/useAuth';
import styles from '@/app/page.module.css';

export default function HomeClient() {
  const { isLoaded, isSignedIn, clerkUser, dbUser, isVerifying, error } = useAuth();

  useEffect(() => {
    // Log authentication state changes
    if (isLoaded) {
      console.log('Auth state:', { isSignedIn, userId: clerkUser?.id });
    }
  }, [isLoaded, isSignedIn, clerkUser]);

  return (
    <div className={styles.homePage}>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}>A private space for imagination</span>
          <h1 className={styles.title}>Meet someone worth coming back to.</h1>
          <p className={styles.description}>Create characters with a voice, a mood, and a memory for the details that make a story feel like yours.</p>
          <div className={styles.actions}>
            <Link href={isSignedIn ? '/characters' : '/characters'} className={styles.primaryAction}>Explore companions <span>→</span></Link>
            <Link href="/characters/create" className={styles.secondaryAction}>Create a character</Link>
          </div>
          {isLoaded && isSignedIn && (
            <div className={styles.accountNote}>
              <span className={styles.statusDot} />
              {isVerifying ? 'Setting up your private space…' : error ? error : dbUser ? `Welcome back, ${clerkUser.firstName || 'friend'}.` : 'Your space is ready.'}
            </div>
          )}
        </div>
        <div className={styles.heroPanel} aria-label="Companion experience preview">
          <div className={styles.panelTop}><span>Now in your orbit</span><span className={styles.panelLive}>LOCAL</span></div>
          <div className={styles.previewAvatar}>A</div>
          <div className={styles.previewName}>Aster</div>
          <div className={styles.previewStatus}>A conversation with room to breathe.</div>
          <div className={styles.previewLine}><span /><span /><span /></div>
          <div className={styles.previewQuote}>“Tell me the version of the story you don’t tell anyone else.”</div>
          <div className={styles.previewFooter}><span>Personality</span><strong>Warm · Curious · Playful</strong></div>
        </div>
      </section>
      <section className={styles.values}>
        <div><span className={styles.valueIndex}>01</span><h2>Distinctive voices</h2><p>Romantic, mysterious, teasing, shy, or entirely your own.</p></div>
        <div><span className={styles.valueIndex}>02</span><h2>Stories that remember</h2><p>Important moments and preferences stay part of the relationship.</p></div>
        <div><span className={styles.valueIndex}>03</span><h2>Made for your pace</h2><p>A calm interface for a quick hello or a long night of conversation.</p></div>
      </section>
    </div>
  );
}
