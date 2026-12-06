import React from 'react';
import { createRoot } from 'react-dom/client';
import { Dashboard } from '@/components/dashboard/dashboard';
const session: any = { user: { id: 'u1', email: 'owner@mieflow.test' } };
createRoot(document.getElementById('root')!).render(<Dashboard session={session} />);
