// Dynamically determine the API base URL based on environment
let API_BASE_URL;

// In browser environments
if (typeof window !== 'undefined') {
  // For client-side code, use the NEXT_PUBLIC_ environment variable
  API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
} else {
  // For server-side code, can use either NEXT_PUBLIC_ or server-only env vars
  API_BASE_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
}

import { isValidObjectId, getObjectIdString } from '@/utils/validation';

let authTokenProvider = null;

const authenticatedFetch = async (url, options = {}) => {
  const token = authTokenProvider ? await authTokenProvider() : null;
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return fetch(url, { ...options, headers });
};

/**
 * Makes API requests to the backend server
 */
const api = {
  setAuthTokenProvider: (provider) => {
    authTokenProvider = provider;
  },
  // Include API base URL for external reference if needed
  baseUrl: API_BASE_URL,
  
  /**
   * Verifies a user with Clerk ID
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with user data
   */
  verifyUser: async (clerkId) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/verify-user`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ clerkId }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to verify user');
      }

      return await response.json();
    } catch (error) {
      console.error('Error verifying user:', error);
      throw error;
    }
  },

  /**
   * Updates a user profile
   * @param {string} clerkId - The Clerk user ID
   * @param {Object} profileData - The profile data to update
   * @returns {Promise<Object>} - Response with updated user data
   */
  updateUserProfile: async (clerkId, profileData) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/users/${clerkId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(profileData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update user profile');
      }

      return await response.json();
    } catch (error) {
      console.error('Error updating user profile:', error);
      throw error;
    }
  },

  /**
   * Creates a new AI character
   * @param {string} clerkId - The Clerk user ID
   * @param {Object} characterData - The character data (name, interests, age, description)
   * @returns {Promise<Object>} - Response with created character data
   */
  createCharacter: async (clerkId, characterData) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/character`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId,
          ...characterData
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create character');
      }

      return await response.json();
    } catch (error) {
      console.error('Error creating character:', error);
      throw error;
    }
  },

  /**
   * Uploads an image for a character
   * @param {string} characterId - The character ID
   * @param {string} clerkId - The Clerk user ID
   * @param {string} imageData - Base64 encoded image data
   * @returns {Promise<Object>} - Response with updated character data
   */
  uploadCharacterImage: async (characterId, clerkId, imageData) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/character/${characterId}/image`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId,
          imageData
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to upload character image');
      }

      return await response.json();
    } catch (error) {
      console.error('Error uploading character image:', error);
      throw error;
    }
  },

  /**
   * Gets all characters for a user
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with characters data
   */
  getUserCharacters: async (clerkId) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/characters/${clerkId}`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to get characters');
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting user characters:', error);
      throw error;
    }
  },

  /**
   * Gets a single character by ID
   * @param {string} characterId - The character ID
   * @param {string} clerkId - Optional Clerk user ID for access verification
   * @returns {Promise<Object>} - Response with character data
   */
  getCharacter: async (characterId, clerkId = null) => {
    try {
      let url = `${API_BASE_URL}/v1/character/${characterId}`;
      if (clerkId) {
        url += `?clerkId=${clerkId}`;
      }

      const response = await authenticatedFetch(url);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to get character');
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting character:', error);
      throw error;
    }
  },

  getOllamaStatus: async () => {
    const response = await authenticatedFetch(`${API_BASE_URL}/v1/ollama/status`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Ollama is unavailable');
    return data;
  },

  /**
   * Creates a new conversation with a character
   * @param {string} clerkId - The Clerk user ID
   * @param {string} characterId - The character ID
   * @param {string} title - Optional conversation title
   * @returns {Promise<Object>} - Response with created conversation data
   */
  createConversation: async (clerkId, characterId, title = null) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId,
          characterId,
          title
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create conversation');
      }

      return await response.json();
    } catch (error) {
      console.error('Error creating conversation:', error);
      throw error;
    }
  },

  /**
   * Gets all conversations for a user
   * @param {string} clerkId - The Clerk user ID
   * @param {string} characterId - Optional character ID to filter by
   * @returns {Promise<Object>} - Response with conversations data
   */
  getUserConversations: async (clerkId, characterId = null) => {
    try {
      let url = `${API_BASE_URL}/v1/conversations/${clerkId}`;
      if (characterId) {
        url += `?characterId=${characterId}`;
      }

      const response = await authenticatedFetch(url);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to get conversations');
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting user conversations:', error);
      throw error;
    }
  },

  /**
   * Gets a single conversation with messages
   * @param {string} clerkId - The Clerk user ID
   * @param {string} conversationId - The conversation ID
   * @returns {Promise<Object>} - Response with conversation and character data
   */
  getConversation: async (clerkId, conversationId) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${clerkId}/${conversationId}`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to get conversation');
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting conversation:', error);
      throw error;
    }
  },

  /**
   * Sends a message in a conversation
   * @param {string} conversationId - The conversation ID
   * @param {string} clerkId - The Clerk user ID
   * @param {string} message - The message content
   * @returns {Promise<Object>} - Response with AI message data
   */
  sendMessage: async (conversationId, clerkId, message) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId,
          message
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to send message');
      }

      return await response.json();
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  },

  /**
   * Streams a companion response as server-sent events while preserving the
   * normal sendMessage JSON endpoint for existing consumers.
   */
  streamMessage: async (conversationId, clerkId, message, { signal, onToken } = {}) => {
    const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'Idempotency-Key': `web_${conversationId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      },
      body: JSON.stringify({ clerkId, message }),
      signal,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || 'Failed to stream message');
    }

    if (!response.body) throw new Error('Streaming is unavailable in this browser');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let eventName = 'message';
    let eventData = [];
    let completion = null;

    const dispatch = () => {
      if (!eventData.length) return;
      const raw = eventData.join('\n');
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        data = raw;
      }
      if (eventName === 'token') onToken?.(data);
      if (eventName === 'done') completion = data;
      if (eventName === 'error') throw new Error(data?.error || 'Companion generation failed');
      eventName = 'message';
      eventData = [];
    };

    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (line === '') {
          dispatch();
        } else if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          eventData.push(line.slice(5).trim());
        }
      }
      if (done) {
        if (buffer.trim()) eventData.push(buffer.trim());
        dispatch();
        break;
      }
    }
    return completion;
  },

  /**
   * Regenerates the AI response for the last message
   * @param {string} conversationId - The conversation ID
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with regenerated AI message data
   */
  regenerateMessage: async (conversationId, clerkId) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationId}/regenerate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to regenerate message');
      }

      return await response.json();
    } catch (error) {
      console.error('Error regenerating message:', error);
      throw error;
    }
  },

  /**
   * Edits a message in a conversation
   * @param {string} conversationId - The conversation ID
   * @param {string} messageId - The message ID
   * @param {string} clerkId - The Clerk user ID
   * @param {string} content - The new message content
   * @returns {Promise<Object>} - Response with edited message data
   */
  editMessage: async (conversationId, messageId, clerkId, content) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationId}/messages/${messageId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId,
          content
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to edit message');
      }

      return await response.json();
    } catch (error) {
      console.error('Error editing message:', error);
      throw error;
    }
  },

  /**
   * Deletes a message from a conversation
   * @param {string} conversationId - The conversation ID
   * @param {string} messageId - The message ID
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with deleted message ID
   */
  deleteMessage: async (conversationId, messageId, clerkId) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationId}/messages/${messageId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete message');
      }

      return await response.json();
    } catch (error) {
      console.error('Error deleting message:', error);
      throw error;
    }
  },

  /**
   * Clears all messages in a conversation
   * @param {string} conversationId - The conversation ID
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with conversation ID
   */
  clearConversation: async (conversationId, clerkId) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationId}/clear`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to clear conversation');
      }

      return await response.json();
    } catch (error) {
      console.error('Error clearing conversation:', error);
      throw error;
    }
  },

  /**
   * Deletes a conversation
   * @param {string} conversationId - The conversation ID
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with deleted conversation ID
   */
  deleteConversation: async (conversationId, clerkId) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete conversation');
      }

      return await response.json();
    } catch (error) {
      console.error('Error deleting conversation:', error);
      throw error;
    }
  },

  /**
   * Updates a conversation title
   * @param {string} conversationId - The conversation ID
   * @param {string} clerkId - The Clerk user ID
   * @param {string} title - The new conversation title
   * @returns {Promise<Object>} - Response with updated conversation data
   */
  updateConversationTitle: async (conversationId, clerkId, title) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId,
          title
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update conversation title');
      }

      return await response.json();
    } catch (error) {
      console.error('Error updating conversation title:', error);
      throw error;
    }
  },

  regenerateConversationTitle: async (conversationId, clerkId) => {
    const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationId}/title/regenerate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clerkId }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Failed to regenerate conversation title');
    return data;
  },

  /**
   * Deletes a character
   * @param {string} characterId - The character ID
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with deleted character ID
   */
  deleteCharacter: async (characterId, clerkId) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/character/${characterId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete character');
      }

      return await response.json();
    } catch (error) {
      console.error('Error deleting character:', error);
      throw error;
    }
  },

  /**
   * Updates a character
   * @param {string} characterId - The character ID
   * @param {string} clerkId - The Clerk user ID
   * @param {Object} characterData - The character data to update
   * @returns {Promise<Object>} - Response with updated character data
   */
  updateCharacter: async (characterId, clerkId, characterData) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/character/${characterId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId,
          ...characterData
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update character');
      }

      return await response.json();
    } catch (error) {
      console.error('Error updating character:', error);
      throw error;
    }
  },
  
  /**
   * Updates a character's emotions
   * @param {string} characterId - The character ID
   * @param {string} clerkId - The Clerk user ID
   * @param {Object} emotions - The emotions to update (happiness, anger, sadness, excitement, curiosity)
   * @returns {Promise<Object>} - Response with updated character data
   */
  updateCharacterEmotions: async (characterId, clerkId, emotions) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/character/${characterId}/emotions`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId,
          emotions
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update character emotions');
      }

      return await response.json();
    } catch (error) {
      console.error('Error updating character emotions:', error);
      throw error;
    }
  },
  
  /**
   * Gets pinned messages for a conversation
   * @param {string|object} conversationId - The conversation ID (can be string or {$oid: string})
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with pinned messages
   */
  getPinnedMessages: async (conversationId, clerkId) => {
    try {
      // Validate inputs
      if (!conversationId) {
        throw new Error('Conversation ID is required');
      }
      
      if (!clerkId) {
        throw new Error('Clerk ID is required');
      }
      
      // Get string value of ObjectId
      const conversationIdStr = getObjectIdString(conversationId);
      if (!conversationIdStr) {
        throw new Error('Invalid conversation ID format');
      }
      
      console.log(`API call: Getting pinned messages for conversation ${conversationIdStr}`);
      console.log(`API URL: ${API_BASE_URL}/v1/conversations/${conversationIdStr}/pinned?clerkId=${clerkId}`);
      
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationIdStr}/pinned?clerkId=${clerkId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: `HTTP error ${response.status}` }));
        throw new Error(errorData.error || `Failed to get pinned messages. Status: ${response.status}`);
      }

      const data = await response.json();
      
      // Log the structure of the response to help debug
      console.log('Pinned messages response data:', {
        success: data.success,
        count: data.count,
        pinnedMessagesCount: data.pinnedMessages?.length || 0,
        sampleMessage: data.pinnedMessages?.length > 0 ? 
          { id: data.pinnedMessages[0].id, role: data.pinnedMessages[0].role } : 
          null
      });
      
      return data;
    } catch (error) {
      console.error('Error getting pinned messages:', error);
      throw error;
    }
  },
  
  /**
   * Gets user limits and usage
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with limits data
   */
  getUserLimits: async (clerkId) => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/users/${clerkId}/limits`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to get user limits');
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting user limits:', error);
      throw error;
    }
  },

  /**
   * Pins a message in a conversation
   * @param {string|object} conversationId - The conversation ID (can be string or {$oid: string})
   * @param {string} messageId - The message ID to pin
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with pin status
   */
  pinMessage: async (conversationId, messageId, clerkId) => {
    try {
      // Get string value of ObjectId
      const conversationIdStr = getObjectIdString(conversationId);
      if (!conversationIdStr) {
        throw new Error('Invalid conversation ID format');
      }
      
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationIdStr}/messages/${messageId}/pin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to pin message');
      }

      return await response.json();
    } catch (error) {
      console.error('Error pinning message:', error);
      throw error;
    }
  },
  
  /**
   * Unpins a message from a conversation
   * @param {string|object} conversationId - The conversation ID (can be string or {$oid: string})
   * @param {string} messageId - The message ID to unpin
   * @param {string} clerkId - The Clerk user ID
   * @returns {Promise<Object>} - Response with unpin status
   */
  unpinMessage: async (conversationId, messageId, clerkId) => {
    try {
      // Get string value of ObjectId
      const conversationIdStr = getObjectIdString(conversationId);
      if (!conversationIdStr) {
        throw new Error('Invalid conversation ID format');
      }
      
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/conversations/${conversationIdStr}/messages/${messageId}/unpin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clerkId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to unpin message');
      }

      return await response.json();
    } catch (error) {
      console.error('Error unpinning message:', error);
      throw error;
    }
  },

  /**
   * Lists structured long-term memories for a character.
   */
  getCharacterMemories: async (characterId, clerkId) => {
    const response = await authenticatedFetch(`${API_BASE_URL}/v1/character/${characterId}/memories?clerkId=${encodeURIComponent(clerkId)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Failed to load character memories');
    return data;
  },

  /** Deletes one owner-scoped character memory. */
  deleteCharacterMemory: async (characterId, memoryId, clerkId) => {
    const response = await authenticatedFetch(`${API_BASE_URL}/v1/character/${characterId}/memories/${memoryId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clerkId }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Failed to delete character memory');
    return data;
  },

  /** Deletes all structured memories for a character without touching chat history. */
  resetCharacterMemories: async (characterId, clerkId) => {
    const response = await authenticatedFetch(`${API_BASE_URL}/v1/character/${characterId}/memories/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clerkId }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Failed to reset character memories');
    return data;
  },

  /**
   * Gets a randomly generated character
   * @returns {Promise<Object>} - Response with random character data
   */
  getRandomCharacter: async () => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/v1/random-character`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate random character');
      }

      return await response.json();
    } catch (error) {
      console.error('Error generating random character:', error);
      throw error;
    }
  }
};

export default api;
