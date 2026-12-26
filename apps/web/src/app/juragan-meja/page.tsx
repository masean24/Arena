'use client';

import React, { useState } from 'react';
import { TopNav } from '@/components/TopNav';
import { AvatarStudioModal } from '@/components/AvatarStudioModal';
import { JuraganMejaClient } from '@/features/juragan-meja/JuraganMejaClient';

export default function JuraganMejaPage() {
  const [profileOpen, setProfileOpen] = useState(false);

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <TopNav showTabs={false} onOpenProfile={() => setProfileOpen(true)} />
      <main className="av-container" style={{ flex: 1, maxWidth: 1380, padding: '12px 14px 32px', width: '100%' }}>
        <JuraganMejaClient />
      </main>
      <AvatarStudioModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}
