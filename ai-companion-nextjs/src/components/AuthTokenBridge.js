'use client';

import { useEffect } from 'react';
import { useAuth } from '@clerk/nextjs';
import api from '@/services/api';

export default function AuthTokenBridge() {
  const { getToken } = useAuth();

  useEffect(() => {
    api.setAuthTokenProvider(getToken);
  }, [getToken]);

  return null;
}

