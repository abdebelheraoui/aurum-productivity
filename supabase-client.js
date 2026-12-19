/* ================= AURUM Supabase Client & Cloud Sync ================= */
(() => {
  const SUPABASE_URL = 'https://ihixoheyibmrnvxmbawz.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_RyQkho9QTvxJcOTsN0NeKQ_rNjbpfvq';

  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    console.warn('[AURUM] Supabase SDK failed to load. Running in offline mode.');
    return;
  }

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  let currentUser = null;
  let syncTimer = null;
  let syncInFlight = false;
  let pendingDb = null;

  function setSyncState(state, title) {
    const dot = document.getElementById('syncStatus');
    if (!dot) return;
    dot.dataset.state = state;
    dot.title = title || (state === 'synced' ? 'Synced to cloud' : state === 'syncing' ? 'Syncing…' : state === 'offline' ? 'Offline — saved locally' : 'Sync error');
  }

  function hasLocalData(d) {
    if (!d) return false;
    return (
      (d.xp || 0) > 0 ||
      (d.tasks?.items?.length || 0) > 0 ||
      (d.habits?.length || 0) > 0 ||
      (d.projects?.length || 0) > 0 ||
      (d.challenges?.length || 0) > 0 ||
      (d.links?.length || 0) > 0 ||
      (d.contacts?.length || 0) > 0 ||
      (d.accounts?.length || 0) > 0
    );
  }

  async function syncTable(table, userId, rows, keepIds) {
    if (rows.length > 0) {
      const { error: upErr } = await client.from(table).upsert(rows, { onConflict: 'user_id,id' });
      if (upErr) throw upErr;
    }

    const { data: existing, error: selErr } = await client
      .from(table)
      .select('id')
      .eq('user_id', userId);
    if (selErr) throw selErr;

    const toDelete = (existing || [])
      .map(r => r.id)
      .filter(id => !keepIds.has(id));

    if (toDelete.length > 0) {
      const { error: delErr } = await client
        .from(table)
        .delete()
        .eq('user_id', userId)
        .in('id', toDelete);
      if (delErr) throw delErr;
    }
  }

  async function pushAll(userId, db) {
    const nowIso = new Date().toISOString();

    // 1. Profile
    const meta = currentUser?.user_metadata || {};
    const profileRow = {
      id: userId,
      display_name: meta.full_name || meta.name || (currentUser?.email ? currentUser.email.split('@')[0] : null),
      avatar_url: meta.avatar_url || null,
      xp: Math.max(0, Number(db.xp) || 0),
      tasks_date: db.tasks?.date || new Date().toISOString().slice(0, 10),
      updated_at: nowIso,
    };
    const { error: pErr } = await client.from('profiles').upsert(profileRow, { onConflict: 'id' });
    if (pErr) throw pErr;

    // 2. Tasks
    const taskItems = db.tasks?.items || [];
    await syncTable(
      'tasks',
      userId,
      taskItems.map((t, idx) => ({
        user_id: userId,
        id: String(t.id),
        title: String(t.title || ''),
        description: String(t.desc || ''),
        done: !!t.done,
        xp_given: !!t.xpGiven,
        position: idx,
        updated_at: nowIso,
      })),
      new Set(taskItems.map(t => String(t.id)))
    );

    // 3. Habits
    const habits = db.habits || [];
    await syncTable(
      'habits',
      userId,
      habits.map(h => ({
        user_id: userId,
        id: String(h.id),
        name: String(h.name || ''),
        description: String(h.desc || ''),
        freq: h.freq === 'weekly' ? 'weekly' : 'daily',
        done_dates: h.done || {},
        streak_awarded: Number(h.streakAwarded) || 0,
        created_at: Number(h.createdAt) || Date.now(),
        updated_at: nowIso,
      })),
      new Set(habits.map(h => String(h.id)))
    );

    // 4. Projects
    const projects = db.projects || [];
    await syncTable(
      'projects',
      userId,
      projects.map(p => ({
        user_id: userId,
        id: String(p.id),
        title: String(p.title || ''),
        description: String(p.desc || ''),
        seed: String(p.seed || ''),
        deadline: String(p.deadline || ''),
        priority: ['low', 'medium', 'high', 'critical'].includes(p.priority) ? p.priority : 'medium',
        milestones: Array.isArray(p.milestones) ? p.milestones : [],
        created_at: Number(p.createdAt) || Date.now(),
        completed_at: p.completedAt || null,
        updated_at: nowIso,
      })),
      new Set(projects.map(p => String(p.id)))
    );

    // 5. Challenges
    const challenges = db.challenges || [];
    await syncTable(
      'challenges',
      userId,
      challenges.map(c => ({
        user_id: userId,
        id: String(c.id),
        title: String(c.title || ''),
        description: String(c.desc || ''),
        seed: String(c.seed || ''),
        progress: Math.max(0, Math.min(100, Number(c.progress) || 0)),
        created_at: Number(c.createdAt) || Date.now(),
        completed_at: c.completedAt || null,
        updated_at: nowIso,
      })),
      new Set(challenges.map(c => String(c.id)))
    );

    // 6. Links
    const links = db.links || [];
    await syncTable(
      'links',
      userId,
      links.map(l => ({
        user_id: userId,
        id: String(l.id),
        url: String(l.url || ''),
        title: String(l.title || ''),
        cat: String(l.cat || 'Other'),
        description: String(l.desc || ''),
        visited: !!l.visited,
        created_at: Number(l.createdAt) || Date.now(),
        updated_at: nowIso,
      })),
      new Set(links.map(l => String(l.id)))
    );

    // 7. Contacts
    const contacts = db.contacts || [];
    await syncTable(
      'contacts',
      userId,
      contacts.map(c => ({
        user_id: userId,
        id: String(c.id),
        name: String(c.name || ''),
        phone: String(c.phone || ''),
        email: String(c.email || ''),
        other: String(c.other || ''),
        updated_at: nowIso,
      })),
      new Set(contacts.map(c => String(c.id)))
    );

    // 8. Vault Accounts
    const accounts = db.accounts || [];
    await syncTable(
      'vault_accounts',
      userId,
      accounts.map(a => ({
        user_id: userId,
        id: String(a.id),
        platform: String(a.platform || ''),
        username: String(a.username || ''),
        contact: String(a.contact || ''),
        password: String(a.password || ''),
        updated_at: nowIso,
      })),
      new Set(accounts.map(a => String(a.id)))
    );
  }

  async function flushSync() {
    if (!currentUser || !pendingDb || syncInFlight) return;
    if (!navigator.onLine) {
      setSyncState('offline', 'Offline — changes will sync when back online');
      return;
    }

    syncInFlight = true;
    setSyncState('syncing', 'Syncing to Supabase…');
    const snapshot = JSON.parse(JSON.stringify(pendingDb));
    pendingDb = null;

    try {
      await pushAll(currentUser.id, snapshot);
      setSyncState('synced', 'Synced to cloud');
    } catch (err) {
      console.error('[AURUM] Cloud sync failed:', err);
      setSyncState('error', `Sync error: ${err?.message || 'Unknown error'}`);
      if (!pendingDb) pendingDb = snapshot;
    } finally {
      syncInFlight = false;
      if (pendingDb && navigator.onLine) {
        setTimeout(flushSync, 300);
      }
    }
  }

  window.addEventListener('online', () => {
    if (pendingDb) flushSync();
  });

  window.AurumCloud = {
    client,
    url: SUPABASE_URL,

    setUser(user) {
      currentUser = user || null;
    },

    getUser() {
      return currentUser;
    },

    async getSession() {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      currentUser = data.session?.user || null;
      return data.session;
    },

    async signInWithEmail(email, password) {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      currentUser = data.user || data.session?.user || null;
      return data;
    },

    async signUpWithEmail(email, password) {
      const emailRedirectTo = new URL('index.html', window.location.href).href;
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo },
      });
      if (error) throw error;
      if (data.session?.user) {
        currentUser = data.session.user;
      }
      return data;
    },

    async signOut() {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      currentUser = null;
      pendingDb = null;
    },

    onAuthStateChange(callback) {
      return client.auth.onAuthStateChange((event, session) => {
        currentUser = session?.user || null;
        callback(event, session);
      });
    },

    async loadAll(userId, fallbackDate) {
      const [
        profileRes,
        tasksRes,
        habitsRes,
        projectsRes,
        challengesRes,
        linksRes,
        contactsRes,
        accountsRes,
      ] = await Promise.all([
        client.from('profiles').select('*').eq('id', userId).maybeSingle(),
        client.from('tasks').select('*').eq('user_id', userId).order('position', { ascending: true }),
        client.from('habits').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
        client.from('projects').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
        client.from('challenges').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
        client.from('links').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        client.from('contacts').select('*').eq('user_id', userId).order('name', { ascending: true }),
        client.from('vault_accounts').select('*').eq('user_id', userId).order('platform', { ascending: true }),
      ]);

      const firstErr = [
        profileRes.error,
        tasksRes.error,
        habitsRes.error,
        projectsRes.error,
        challengesRes.error,
        linksRes.error,
        contactsRes.error,
        accountsRes.error,
      ].find(Boolean);
      if (firstErr) throw firstErr;

      const profile = profileRes.data;
      const remoteDb = {
        xp: profile?.xp || 0,
        tasks: {
          date: profile?.tasks_date || fallbackDate,
          items: (tasksRes.data || []).map(t => ({
            id: t.id,
            title: t.title,
            desc: t.description || '',
            done: !!t.done,
            xpGiven: !!t.xp_given,
          })),
        },
        habits: (habitsRes.data || []).map(h => ({
          id: h.id,
          name: h.name,
          desc: h.description || '',
          freq: h.freq,
          done: h.done_dates || {},
          createdAt: Number(h.created_at) || Date.now(),
          streakAwarded: Number(h.streak_awarded) || 0,
        })),
        projects: (projectsRes.data || []).map(p => ({
          id: p.id,
          title: p.title,
          desc: p.description || '',
          seed: p.seed || '',
          deadline: p.deadline || '',
          priority: p.priority || 'medium',
          milestones: Array.isArray(p.milestones) ? p.milestones : [],
          createdAt: Number(p.created_at) || Date.now(),
          completedAt: p.completed_at || null,
        })),
        challenges: (challengesRes.data || []).map(c => ({
          id: c.id,
          title: c.title,
          desc: c.description || '',
          seed: c.seed || '',
          progress: Number(c.progress) || 0,
          createdAt: Number(c.created_at) || Date.now(),
          completedAt: c.completed_at || null,
        })),
        links: (linksRes.data || []).map(l => ({
          id: l.id,
          url: l.url,
          title: l.title,
          cat: l.cat || 'Other',
          desc: l.description || '',
          visited: !!l.visited,
          createdAt: Number(l.created_at) || Date.now(),
        })),
        contacts: (contactsRes.data || []).map(c => ({
          id: c.id,
          name: c.name,
          phone: c.phone || '',
          email: c.email || '',
          other: c.other || '',
        })),
        accounts: (accountsRes.data || []).map(a => ({
          id: a.id,
          platform: a.platform,
          username: a.username,
          contact: a.contact || '',
          password: a.password || '',
        })),
      };

      const isRemoteEmpty = !hasLocalData(remoteDb);
      setSyncState('synced', 'Synced to cloud');
      return { data: remoteDb, isEmpty: isRemoteEmpty };
    },

    hasLocalData,

    scheduleSync(db) {
      if (!currentUser) return;
      pendingDb = db;
      clearTimeout(syncTimer);
      setSyncState(navigator.onLine ? 'syncing' : 'offline');
      syncTimer = setTimeout(flushSync, 550);
    },

    async pushNow(db) {
      if (!currentUser) return;
      pendingDb = db;
      clearTimeout(syncTimer);
      await flushSync();
    },

    async eraseAll(userId) {
      const tables = ['tasks', 'habits', 'projects', 'challenges', 'links', 'contacts', 'vault_accounts'];
      await Promise.all(tables.map(t => client.from(t).delete().eq('user_id', userId)));
      await client.from('profiles').update({ xp: 0, updated_at: new Date().toISOString() }).eq('id', userId);
      setSyncState('synced', 'Cloud data erased');
    },
  };
})();
