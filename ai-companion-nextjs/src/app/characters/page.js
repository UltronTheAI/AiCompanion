"use client";

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';
import api from '@/services/api';
import styles from './characters.module.css';
import Image from 'next/image';

export default function CharactersPage() {
  const { user, isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [characters, setCharacters] = useState([]);
  const [error, setError] = useState(null);
  const [limits, setLimits] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [characterToDelete, setCharacterToDelete] = useState(null);
  const [search, setSearch] = useState('');

  const fetchCharacters = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.getUserCharacters(user.id);
      setCharacters(response.characters);
      setError(null);
    } catch (err) {
      console.error('Error fetching characters:', err);
      setError('Failed to load characters. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  const fetchLimits = useCallback(async () => {
    try {
      const response = await api.getUserLimits(user.id);
      setLimits(response.limits);
    } catch (err) {
      console.error('Error fetching limits:', err);
    }
  }, [user?.id]);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      router.push('/');
    } else if (isLoaded && isSignedIn && user) {
      fetchCharacters();
      fetchLimits();
    }
  }, [isLoaded, isSignedIn, router, fetchCharacters, fetchLimits, user]);

  const handleDeleteClick = (character) => {
    setCharacterToDelete(character);
  };

  const confirmDelete = async () => {
    if (!characterToDelete) return;
    
    try {
      setIsDeleting(true);
      await api.deleteCharacter(characterToDelete._id, user.id);
      setCharacters(characters.filter(c => c._id !== characterToDelete._id));
      setCharacterToDelete(null);
      fetchLimits(); // Refresh limits after deletion
    } catch (err) {
      console.error('Error deleting character:', err);
      setError('Failed to delete character. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const cancelDelete = () => {
    setCharacterToDelete(null);
  };

  const visibleCharacters = characters.filter((character) => {
    const query = search.toLowerCase();
    return !query || character.name?.toLowerCase().includes(query) || character.description?.toLowerCase().includes(query);
  });

  if (!isLoaded || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="spinner-border" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="mt-2">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerCopy}>
          <span className={styles.eyebrow}>Your collection</span>
          <h1 className={styles.title}>Meet your companions</h1>
          <p className={styles.subtitle}>Characters with a point of view, a mood, and room for a story to unfold.</p>
        </div>
        {limits && (
          <div className={styles.limitsInfo}>
            <span>Characters: {limits.characters.used}/{limits.characters.limit}</span>
          </div>
        )}
        <Link href="/characters/create" className={styles.createButton}>
          Create Character
        </Link>
      </div>

      <label className={styles.searchBox}>
        <span aria-hidden="true">⌕</span>
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your characters" />
      </label>

      {error && <div className={styles.errorMessage}>{error}</div>}

      {visibleCharacters.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>🤖</div>
          <h2>{search ? 'No matches found' : 'No characters yet'}</h2>
          <p>{search ? 'Try a different name or description.' : 'Create your first character to begin.'}</p>
          {!search && <Link href="/characters/create" className={styles.createEmptyButton}>Create Character</Link>}
        </div>
      ) : (
        <div className={styles.charactersGrid}>
          {visibleCharacters.map(character => (
            <div key={character._id} className={styles.characterCard}>
              <div className={styles.characterImage}>
                {character.avatarUrl ? (
                  <Image 
                    src={character.avatarUrl} 
                    alt={character.name}
                    width={120}
                    height={120}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className={styles.placeholderImage}>
                    {character.name.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              <div className={styles.characterInfo}>
                <h3 className={styles.characterName}>
                  <Link href={`/characters/${character._id}`} className="hover:underline">
                    {character.name}
                  </Link>
                </h3>
                {character.age && <p className={styles.characterAge}>Age: {character.age}</p>}
                {character.interests && character.interests.length > 0 && (
                  <div className={styles.interestTags}>
                    {character.interests.slice(0, 3).map((interest, index) => (
                      <span key={index} className={styles.interestTag}>
                        {interest}
                      </span>
                    ))}
                    {character.interests.length > 3 && (
                      <span className={styles.moreTag}>
                        +{character.interests.length - 3} more
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className={styles.characterActions}>
                <Link href={`/characters/${character._id}`} className={styles.viewButton}>
                  View
                </Link>
                <Link href={`/chat/${character._id}`} className={styles.chatButton}>
                  Chat
                </Link>
                <Link href={`/characters/edit/${character._id}`} className={styles.editButton}>
                  Edit
                </Link>
                <button 
                  onClick={() => handleDeleteClick(character)} 
                  className={styles.deleteButton}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {characterToDelete && (
        <div className={styles.modalOverlay}>
          <div className={styles.modal}>
            <h3 className={styles.modalTitle}>Delete Character</h3>
            <p>
              Are you sure you want to delete <strong>{characterToDelete.name}</strong>?
              This will also delete all conversations with this character.
            </p>
            <div className={styles.modalActions}>
              <button 
                onClick={cancelDelete} 
                className={styles.cancelButton}
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button 
                onClick={confirmDelete} 
                className={styles.confirmDeleteButton}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
