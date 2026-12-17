
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { User, Match, PlayerEntry, TeamDraft } from './types';
import Login, { PendingInviteInfo } from './components/Login';
import Navbar from './components/Navbar';
import MatchCard from './components/MatchCard';
import MatchModal from './components/MatchModal';
import ProfileModal from './components/ProfileModal';
import RankingModal from './components/RankingModal';
import FinishMatchModal from './components/FinishMatchModal';
import HistoryModal from './components/HistoryModal';
import PendingRatingsModal from './components/PendingRatingsModal';
import AddGuestModal from './components/AddGuestModal';
import RemoveGuestModal from './components/RemoveGuestModal';
import AdminResetPasswordModal from './components/AdminResetPasswordModal';
import CashboxModal from './components/CashboxModal';

import { supabase } from './services/supabase';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [historyMatches, setHistoryMatches] = useState<Match[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [isRankingLoading, setIsRankingLoading] = useState(false);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isRankingModalOpen, setIsRankingModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isPendingRatingsModalOpen, setIsPendingRatingsModalOpen] = useState(false);
  const [pendingMatchesToRate, setPendingMatchesToRate] = useState<Match[]>([]);
  const [finishingMatchId, setFinishingMatchId] = useState<string | null>(null);
  
  const [isGuestModalOpen, setIsGuestModalOpen] = useState(false);
  const [guestMatchId, setGuestMatchId] = useState<string | null>(null);

  const [isRemoveGuestModalOpen, setIsRemoveGuestModalOpen] = useState(false);
  const [removeGuestMatchId, setRemoveGuestMatchId] = useState<string | null>(null);
  const [isAdminResetPasswordOpen, setIsAdminResetPasswordOpen] = useState(false);
  const [isCashboxModalOpen, setIsCashboxModalOpen] = useState(false);

  const [allUsers, setAllUsers] = useState<Record<string, User>>({});

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('futsalbado_theme');
    return (saved as 'light' | 'dark') || 'light';
  });
  const [toast, setToast] = useState<{ message: string, visible: boolean }>({ message: '', visible: false });
  const [highlightedMatchId, setHighlightedMatchId] = useState<string | null>(null);
  const [pendingInvite, setPendingInvite] = useState<PendingInviteInfo | null>(() => {
    try {
      const hash = window.location.hash;
      if (hash.startsWith('#invite=')) {
        const raw = hash.slice('#invite='.length);
        const [matchIdPart, rest] = raw.split('&');
        const params = new URLSearchParams(rest || '');
        const inviterId = params.get('by') || undefined;
        if (matchIdPart) {
          const info: PendingInviteInfo = { matchId: matchIdPart.trim(), inviterId };
          sessionStorage.setItem('futsalbado_pending_invite', JSON.stringify(info));
          return info;
        }
      }
      const saved = sessionStorage.getItem('futsalbado_pending_invite');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const realtimeTimerRef = useRef<number | null>(null);

  // Helper para limpar sorteio caso o elenco mude
  const clearMatchDraft = async (matchId: string) => {
    try {
      await supabase.from('team_drafts').delete().eq('match_id', matchId);
    } catch (err) {
      console.error('Erro ao limpar sorteio:', err);
    }
  };

  // Lógica de Debounce para a busca
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300); // 300ms de atraso para evitar filtragem excessiva enquanto digita

    return () => clearTimeout(timer);
  }, [searchQuery]);
  const formatMatchData = (matchesData: any[], userMap: Record<string, User>) => {
    return (matchesData || []).map((m: any) => {
      let draftRaw = null;
      if (m.team_drafts) {
        draftRaw = Array.isArray(m.team_drafts) ? (m.team_drafts.length > 0 ? m.team_drafts[0] : null) : m.team_drafts;
      }
      const draft: TeamDraft | null = draftRaw ? {
        id: draftRaw.id,
        teamAmarelo: draftRaw.team_amarelo as string[],
        teamLaranja: draftRaw.team_laranja as string[],
        justification: draftRaw.justification
      } : null;
      return {
        id: m.id,
        title: m.title,
        date: m.date,
        time: (m.time || '00:00:00').substring(0, 5),
        location: m.location,
        locationUri: m.location_uri,
        pixKey: m.pix_key || '',
        maxPlayers: m.max_players,
        pricePerPlayer: Number(m.price_per_player),
        players: (m.match_players || []).map((mp: any) => {
          const user = userMap[mp.user_id];
          return {
            userId: mp.user_id,
            name: user?.name || 'Carregando...',
            avatar: user?.avatar || `https://api.dicebear.com/7.x/pixel-art/svg?seed=${mp.user_id}`,
            position: user?.position || 'Meio',
            rating: user?.rating || 3,
            weight: user?.weight || 75,
            status: mp.status,
            paid: Boolean(mp.paid),
            isGuest: Boolean(mp.is_guest),
            invitedBy: mp.invited_by || undefined,
            isMonthly: Boolean(user?.isMonthly),
            joinedAt: new Date(mp.joined_at).getTime()
          };
        }),
        organizerId: m.organizer_id,
        description: m.description,
        draft: draft,
        status: m.status,
        scoreAmarelo: m.score_amarelo,
        scoreLaranja: m.score_laranja
      };
    });
  };

  const fetchUsersByIds = async (userIds: string[]) => {
    if (userIds.length === 0) return {};
    try {
      // Busca leve com avatar_url (ignora base64 legado de vários MB e exibe URLs reais do Storage/DiceBear)
      const { data, error } = await supabase
        .from('users')
        .select('id, name, phone, avatar_url, position, rating, weight, "isAdmin", is_monthly')
        .in('id', userIds);
      
      if (error) throw error;
      
      const userMap: Record<string, User> = { ...allUsers };
      data?.forEach((u: any) => {
        userMap[u.id] = {
          id: u.id,
          name: u.name,
          phone: u.phone,
          avatar: u.avatar_url || allUsers[u.id]?.avatar || `https://api.dicebear.com/7.x/pixel-art/svg?seed=${u.id}`,
          position: u.position,
          rating: u.rating,
          weight: u.weight,
          isAdmin: u.isAdmin,
          isMonthly: Boolean(u.is_monthly)
        };
      });
      setAllUsers(prev => ({ ...prev, ...userMap }));
      return userMap;
    } catch (error) {
      console.error('Erro ao buscar usuários específicos:', error);
      return allUsers;
    }
  };

  const fetchAllUsers = async () => {
    setIsRankingLoading(true);
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, phone, avatar_url, position, rating, weight, "isAdmin", is_monthly')
        .order('rating', { ascending: false })
        .limit(200); // Suporta toda a base atual com folga
      
      if (error) throw error;
      
      const userMap: Record<string, User> = { ...allUsers };
      data?.forEach((u: any) => {
        userMap[u.id] = {
          id: u.id,
          name: u.name,
          phone: u.phone,
          avatar: u.avatar_url || allUsers[u.id]?.avatar || `https://api.dicebear.com/7.x/pixel-art/svg?seed=${u.id}`,
          position: u.position,
          rating: u.rating,
          weight: u.weight,
          isAdmin: u.isAdmin,
          isMonthly: Boolean(u.is_monthly)
        };
      });
      setAllUsers(prev => ({ ...prev, ...userMap }));
      return userMap;
    } catch (error) {
      console.error('Erro ao buscar todos os usuários:', error);
      return {};
    } finally {
      setIsRankingLoading(false);
    }
  };




  const fetchMatches = async (attempt = 1) => {
    try {
      // OTIMIZAÇÃO SUPREMA: Removemos o JOIN com users que causava timeout
      const { data: matchesData, error: matchesError } = await supabase
        .from('matches')
        .select(`
          *,
          team_drafts (*),
          match_players (*)
        `)
        .eq('status', 'open')
        .order('date', { ascending: true });

      if (matchesError) throw matchesError;

      // 1. Coletar IDs de usuários das partidas abertas
      const userIds = new Set<string>();
      if (currentUser) userIds.add(currentUser.id);
      matchesData?.forEach(m => {
        m.match_players?.forEach((mp: any) => userIds.add(mp.user_id));
      });

      // 2. Buscar apenas estes usuários
      const userMap = await fetchUsersByIds(Array.from(userIds));
      const formattedMatches = formatMatchData(matchesData, userMap);

      setMatches(formattedMatches);

    } catch (error: any) {
      if (error?.code === '57014' && attempt < 3) {
        console.warn(`Timeout na busca (tentativa ${attempt}/3). Retentando...`);
        setTimeout(() => fetchMatches(attempt + 1), 1000);
        return;
      }
      console.error('Erro ao buscar partidas:', error);
    }
  };

  const fetchHistoryMatches = async () => {
    setIsHistoryLoading(true);
    try {
      // OTIMIZAÇÃO: Sem JOIN de usuários no histórico
      const { data: matchesData, error } = await supabase
        .from('matches')
        .select(`
          *,
          team_drafts (*),
          match_players (*)
        `)
        .eq('status', 'finished')
        .order('date', { ascending: false });

      if (error) throw error;
      
      // 1. Coletar IDs de usuários do histórico
      const userIds = new Set<string>();
      matchesData?.forEach(m => {
        m.match_players?.forEach((mp: any) => userIds.add(mp.user_id));
      });

      // 2. Buscar apenas estes usuários
      const userMap = await fetchUsersByIds(Array.from(userIds));
      const formattedMatches = formatMatchData(matchesData, userMap);
      setHistoryMatches(formattedMatches);

    } catch (error: any) {
      console.error('Erro ao buscar histórico:', error);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const fetchRankingUsers = async () => {
    await fetchAllUsers();
  };



  const checkPendingRatings = async (userId: string) => {
    try {
      // 1. Buscar partidas que o usuário participou e estão finalizadas
      const { data: participationData, error: partError } = await supabase
        .from('match_players')
        .select(`
          match_id,
          matches (*)
        `)
        .eq('user_id', userId)
        .eq('status', 'confirmado');

      if (partError) throw partError;

      const finishedMatchesUserPlayed = (participationData || [])
        .map((p: any) => Array.isArray(p.matches) ? p.matches[0] : p.matches)
        .filter(m => m && m.status === 'finished');

      if (finishedMatchesUserPlayed.length === 0) {
        setPendingMatchesToRate([]);
        return;
      }


      // 2. Buscar avaliações enviadas pelo usuário
      const { data: userRatings, error: rateError } = await supabase
        .from('player_ratings')
        .select('match_id')
        .eq('rater_id', userId);

      if (rateError) throw rateError;

      const ratedMatchIds = new Set(userRatings?.map(r => r.match_id) || []);

      // 3. Filtrar apenas as partidas ainda não avaliadas
      const unratedMatches = finishedMatchesUserPlayed.filter(m => !ratedMatchIds.has(m.id));
      if (unratedMatches.length === 0) {
        setPendingMatchesToRate([]);
        return;
      }

      // 4. Buscar os jogadores confirmados dessas partidas pendentes para o modal de avaliação funcionar
      const unratedMatchIds = unratedMatches.map((m: any) => m.id);
      const { data: playersData, error: playersError } = await supabase
        .from('match_players')
        .select('*')
        .in('match_id', unratedMatchIds)
        .eq('status', 'confirmado');

      if (playersError) throw playersError;

      const userIds = Array.from(new Set((playersData || []).map((mp: any) => mp.user_id)));
      const userMap = await fetchUsersByIds(userIds);

      const playersByMatch: Record<string, PlayerEntry[]> = {};
      (playersData || []).forEach((mp: any) => {
        const u = userMap[mp.user_id];
        if (!playersByMatch[mp.match_id]) playersByMatch[mp.match_id] = [];
        playersByMatch[mp.match_id].push({
          userId: mp.user_id,
          name: u?.name || 'Jogador',
          avatar: u?.avatar || `https://api.dicebear.com/7.x/pixel-art/svg?seed=${mp.user_id}`,
          position: u?.position || 'Meio',
          rating: u?.rating || 3,
          weight: u?.weight || 75,
          status: mp.status,
          joinedAt: new Date(mp.joined_at).getTime()
        });
      });

      const pendingMatches = unratedMatches.map((m: any) => ({
        ...m,
        locationUri: m.location_uri,
        pixKey: m.pix_key || '',
        maxPlayers: m.max_players,
        pricePerPlayer: Number(m.price_per_player),
        organizerId: m.organizer_id,
        players: playersByMatch[m.id] || []
      }));

      setPendingMatchesToRate(pendingMatches);
    } catch (error) {
      console.error('Erro ao checar avaliações pendentes:', error);
    }
  };


  useEffect(() => {
    if (currentUser) {
      checkPendingRatings(currentUser.id);
    }
  }, [currentUser]);


  useEffect(() => {
    const checkSession = async () => {
      // Verifica se o Supabase tem uma sessão ativa real
      const { data: { session } } = await supabase.auth.getSession();
      const savedUser = localStorage.getItem('futsalbado_user');

      if (session && savedUser) {
        // Carrega imediatamente do cache local e sincroniza com o banco para pegar rating/admin/avatar atualizados
        const localUser = JSON.parse(savedUser);
        setCurrentUser(localUser);
        setAllUsers(prev => ({ ...prev, [localUser.id]: localUser }));

        const { data: freshUser } = await supabase
          .from('users')
          .select('id, name, phone, avatar_url, position, rating, weight, "isAdmin", is_monthly')
          .eq('id', session.user.id)
          .single();

        if (freshUser) {
          const syncedUser: User = {
            id: freshUser.id,
            name: freshUser.name,
            phone: freshUser.phone,
            avatar: (freshUser as any).avatar_url || localUser.avatar || `https://api.dicebear.com/7.x/pixel-art/svg?seed=${freshUser.id}`,
            rating: freshUser.rating,
            position: freshUser.position,
            weight: freshUser.weight,
            isAdmin: freshUser.isAdmin,
            isMonthly: Boolean((freshUser as any).is_monthly)
          };
          setCurrentUser(syncedUser);
          setAllUsers(prev => ({ ...prev, [syncedUser.id]: syncedUser }));
          localStorage.setItem('futsalbado_user', JSON.stringify(syncedUser));
        }
      } else if (savedUser) {
        // Tem dados locais mas a sessão do Supabase expirou/não existe
        console.warn('Sessão do Supabase expirada ou inexistente. Forçando logout local.');
        localStorage.removeItem('futsalbado_user');
        setCurrentUser(null);
        setPendingMatchesToRate([]);
      }

      fetchMatches();
    };

    checkSession();
  }, []);

  // Atualização em tempo real via Supabase Realtime
  useEffect(() => {
    if (!currentUser) return;

    const scheduleRefresh = () => {
      if (realtimeTimerRef.current) {
        window.clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = window.setTimeout(() => {
        fetchMatches();
      }, 400);
    };

    const channel = supabase
      .channel('futsalbado-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_players' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_drafts' }, scheduleRefresh)
      .subscribe();

    return () => {
      if (realtimeTimerRef.current) window.clearTimeout(realtimeTimerRef.current);
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id]);

  // Escuta mudanças de hash (#invite=...) mesmo sem recarregar a página
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#invite=')) {
        const raw = hash.slice('#invite='.length);
        const [matchIdPart, rest] = raw.split('&');
        const params = new URLSearchParams(rest || '');
        const inviterId = params.get('by') || undefined;
        if (matchIdPart) {
          const info: PendingInviteInfo = { matchId: matchIdPart.trim(), inviterId };
          sessionStorage.setItem('futsalbado_pending_invite', JSON.stringify(info));
          setPendingInvite(info);
        }
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Carrega detalhes do convite (título da partida e nome de quem convidou) para exibir no Login/Cadastro
  useEffect(() => {
    if (!pendingInvite || (pendingInvite.matchTitle && (!pendingInvite.inviterId || pendingInvite.inviterName))) return;
    const loadInviteDetails = async () => {
      try {
        const [{ data: matchRow }, inviterRes] = await Promise.all([
          supabase.from('matches').select('title').eq('id', pendingInvite.matchId).single(),
          pendingInvite.inviterId
            ? supabase.from('users').select('name').eq('id', pendingInvite.inviterId).single()
            : Promise.resolve({ data: null }),
        ]);
        setPendingInvite(prev =>
          prev
            ? {
                ...prev,
                matchTitle: matchRow?.title || prev.matchTitle,
                inviterName: (inviterRes as any)?.data?.name || prev.inviterName,
              }
            : null
        );
      } catch (err) {
        console.warn('Não foi possível carregar detalhes do convite:', err);
      }
    };
    loadInviteDetails();
  }, [pendingInvite?.matchId, pendingInvite?.inviterId]);

  // Processa automaticamente o convite assim que o usuário estiver logado
  useEffect(() => {
    if (!currentUser || !pendingInvite) return;

    const acceptInvite = async () => {
      const invite = pendingInvite;
      // Limpa imediatamente para evitar execução duplicada
      setPendingInvite(null);
      sessionStorage.removeItem('futsalbado_pending_invite');
      if (window.location.hash.startsWith('#invite=')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }

      try {
        const { data: matchRow, error: matchErr } = await supabase
          .from('matches')
          .select('id, title, max_players, status, match_players(user_id, status)')
          .eq('id', invite.matchId)
          .single();

        if (matchErr || !matchRow) {
          showToast('Partida do convite não encontrada.');
          return;
        }
        if (matchRow.status === 'finished') {
          showToast('Esta pelada já foi finalizada.');
          return;
        }

        const existingPlayers = (matchRow as any).match_players || [];
        if (existingPlayers.some((p: any) => p.user_id === currentUser.id)) {
          showToast(`Você já está na lista de "${matchRow.title}"! ⚽`);
          setHighlightedMatchId(matchRow.id);
          return;
        }

        const confirmedCount = existingPlayers.filter((p: any) => p.status === 'confirmado').length;
        const isFull = confirmedCount >= matchRow.max_players;
        const newStatus = isFull ? 'pendente' : 'confirmado';

        const { error: insertErr } = await supabase
          .from('match_players')
          .insert([{
            match_id: matchRow.id,
            user_id: currentUser.id,
            status: newStatus,
            is_guest: true,
            invited_by: invite.inviterId && invite.inviterId !== currentUser.id ? invite.inviterId : null,
          }]);

        if (insertErr && insertErr.code !== '23505') throw insertErr;

        if (!isFull) {
          await clearMatchDraft(matchRow.id);
          showToast(`Convite aceito! Você está confirmado em "${matchRow.title}"! 🎟️⚽`);
        } else {
          showToast(`Partida lotada! Você entrou na lista de espera de "${matchRow.title}". ⏳`);
        }
        setHighlightedMatchId(matchRow.id);
        fetchMatches();
      } catch (err) {
        console.error('Erro ao aceitar convite:', err);
        showToast('Não foi possível confirmar automaticamente pelo convite.');
      }
    };

    acceptInvite();
  }, [currentUser?.id, pendingInvite?.matchId]);

  // Suporte a deep link compartilhado: /#match=<id>
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith('#match=') || matches.length === 0) return;

    const targetId = hash.replace('#match=', '').trim();
    if (!targetId) return;

    const exists = matches.some(m => m.id === targetId);
    if (!exists) return;

    setHighlightedMatchId(targetId);
    setTimeout(() => {
      const el = document.getElementById(`match-${targetId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 150);

    const clearTimer = setTimeout(() => setHighlightedMatchId(null), 5000);
    return () => clearTimeout(clearTimer);
  }, [matches]);

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }
    localStorage.setItem('futsalbado_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  const showToast = (message: string) => {
    setToast({ message, visible: true });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 3000);
  };

  const handleLogin = (user: User) => {
    setCurrentUser(user);
    setAllUsers(prev => ({ ...prev, [user.id]: user }));
    localStorage.setItem('futsalbado_user', JSON.stringify(user));
  };

  const handleUpdateProfile = async (updatedUser: User) => {
    try {
      let finalAvatar = updatedUser.avatar;

      // Se for foto nova em base64 (câmera/galeria), envia para o Supabase Storage (bucket público 'avatars')
      if (finalAvatar && finalAvatar.startsWith('data:image/')) {
        try {
          const response = await fetch(finalAvatar);
          const blob = await response.blob();
          const filePath = `${updatedUser.id}/avatar.jpg`;
          const { error: uploadError } = await supabase.storage
            .from('avatars')
            .upload(filePath, blob, {
              upsert: true,
              contentType: 'image/jpeg',
              cacheControl: '3600',
            });

          if (!uploadError) {
            const { data: publicUrlData } = supabase.storage
              .from('avatars')
              .getPublicUrl(filePath);
            if (publicUrlData?.publicUrl) {
              finalAvatar = `${publicUrlData.publicUrl}?t=${Date.now()}`;
            }
          } else {
            console.warn('Fallback: não foi possível enviar ao Storage, salvando inline:', uploadError);
          }
        } catch (storageErr) {
          console.warn('Erro ao enviar avatar para Storage:', storageErr);
        }
      }

      const savedUser: User = { ...updatedUser, avatar: finalAvatar };

      // 1. Atualizar no Supabase
      const { error } = await supabase
        .from('users')
        .update({
          name: savedUser.name,
          position: savedUser.position,
          rating: savedUser.rating,
          weight: savedUser.weight,
          avatar: savedUser.avatar
        })
        .eq('id', savedUser.id);

      if (error) throw error;

      // 2. Atualizar estado local
      setCurrentUser(savedUser);
      setAllUsers(prev => ({ ...prev, [savedUser.id]: savedUser }));
      localStorage.setItem('futsalbado_user', JSON.stringify(savedUser));

      setMatches(prev => prev.map(match => ({
        ...match,
        players: match.players.map(p => p.userId === savedUser.id ? { ...p, name: savedUser.name, avatar: savedUser.avatar } : p)
      })));

      setIsProfileModalOpen(false);
      showToast('Perfil atualizado com sucesso! ⚡');
    } catch (error) {
      console.error('Erro ao atualizar perfil:', error);
      showToast('Erro ao atualizar perfil. Tente novamente.');
    }
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('Erro ao encerrar sessão no Supabase:', err);
    }
    setCurrentUser(null);
    setHistoryMatches([]);
    setPendingMatchesToRate([]);
    localStorage.removeItem('futsalbado_user');
  };


  const handleSaveMatch = async (matchData: Partial<Match>) => {
    if (!currentUser || currentUser.id.startsWith('guest_')) return;

    const basePayload: Record<string, any> = {
      title: matchData.title || 'Novo Jogo',
      date: matchData.date || '',
      time: matchData.time || '',
      location: matchData.location || '',
      location_uri: matchData.locationUri || '',
      max_players: matchData.maxPlayers || 10,
      price_per_player: matchData.pricePerPlayer ?? 0,
      description: matchData.description || ''
    };

    const payloadWithPix = matchData.pixKey !== undefined
      ? { ...basePayload, pix_key: matchData.pixKey || null }
      : basePayload;

    try {
      if (editingMatch) {
        let { error } = await supabase
          .from('matches')
          .update(payloadWithPix)
          .eq('id', editingMatch.id);

        if (error && (error.code === 'PGRST204' || error.code === '42703')) {
          // Coluna pix_key ainda não aplicada no banco de produção — salva sem pix_key
          const retry = await supabase.from('matches').update(basePayload).eq('id', editingMatch.id);
          error = retry.error;
          if (!error && matchData.pixKey) {
            showToast('Pelada atualizada! Aplique a migration 00012 para salvar a chave Pix.');
          }
        }

        if (error) throw error;
        showToast('Pelada atualizada com sucesso! ✏️');
      } else {
        let { error } = await supabase
          .from('matches')
          .insert([{ ...payloadWithPix, organizer_id: currentUser.id }]);

        if (error && (error.code === 'PGRST204' || error.code === '42703')) {
          const retry = await supabase
            .from('matches')
            .insert([{ ...basePayload, organizer_id: currentUser.id }]);
          error = retry.error;
          if (!error && matchData.pixKey) {
            showToast('Pelada criada! Aplique a migration 00012 para habilitar a chave Pix.');
          }
        }

        if (error) throw error;
        showToast('Pelada convocada! Bora pro jogo! ⚽');
      }

      setIsModalOpen(false);
      setEditingMatch(null);
      fetchMatches();
    } catch (error) {
      console.error('Erro ao salvar partida:', error);
      showToast('Erro ao salvar a partida.');
    }
  };

  const handleFinishMatch = async (scoreAmarelo: number, scoreLaranja: number) => {
    if (!finishingMatchId) return;

    try {
      const { error } = await supabase
        .from('matches')
        .update({
          status: 'finished',
          score_amarelo: scoreAmarelo,
          score_laranja: scoreLaranja
        })
        .eq('id', finishingMatchId);

      if (error) throw error;

      showToast('Partida finalizada! Placar gravado com sucesso. 🏆');
      setFinishingMatchId(null);
      fetchMatches();
    } catch (error) {
      console.error('Erro ao finalizar partida:', error);
      showToast('Erro ao salvar o placar.');
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    try {
      const { error } = await supabase
        .from('matches')
        .delete()
        .eq('id', matchId);

      if (error) throw error;

      showToast('Pelada cancelada e removida. 🗑️');
      fetchMatches();
    } catch (error) {
      console.error('Erro ao deletar partida:', error);
      showToast('Erro ao deletar a partida.');
    }
  };

  const joinMatch = async (matchId: string) => {
    if (!currentUser) return;

    const match = matches.find(m => m.id === matchId);
    if (!match) return;

    const existingEntry = match.players.find(p => p.userId === currentUser.id);
    const confirmedPlayers = match.players.filter(p => p.status === 'confirmado');
    const waitlistPlayers = match.players
      .filter(p => p.status === 'pendente')
      .sort((a, b) => Number(a.joinedAt) - Number(b.joinedAt));

    try {
      if (existingEntry) {
        const wasConfirmed = existingEntry.status === 'confirmado';
        const { error } = await supabase
          .from('match_players')
          .delete()
          .eq('match_id', matchId)
          .eq('user_id', currentUser.id);

        if (error) throw error;

        if (wasConfirmed) {
          // Se houver alguém na fila de espera, promove automaticamente o primeiro da fila
          if (waitlistPlayers.length > 0) {
            const nextInLine = waitlistPlayers[0];
            await supabase
              .from('match_players')
              .update({ status: 'confirmado' })
              .eq('match_id', matchId)
              .eq('user_id', nextInLine.userId);
          }
          await clearMatchDraft(matchId);
          showToast('Presença cancelada. Que pena! ❌');
        } else {
          showToast('Você saiu da lista de espera. 👋');
        }
      } else {
        const isFull = confirmedPlayers.length >= match.maxPlayers;
        const newStatus = isFull ? 'pendente' : 'confirmado';

        const { error } = await supabase
          .from('match_players')
          .insert([{
            match_id: matchId,
            user_id: currentUser.id,
            status: newStatus
          }]);

        if (error) throw error;
        if (!isFull) {
          await clearMatchDraft(matchId);
          showToast('Confirmado na lista! Toca o terror! ⚽🔥');
        } else {
          showToast('Vagas lotadas! Você entrou na lista de espera. ⏳');
        }
      }
      fetchMatches();
    } catch (error) {
      console.error('Erro ao entrar/sair da partida:', error);
      showToast('Erro ao processar sua solicitação.');
    }
  };

  const handleTogglePaid = async (matchId: string, userId: string, paid: boolean) => {
    if (!currentUser?.isAdmin) return;
    try {
      const { error } = await supabase
        .from('match_players')
        .update({ paid })
        .eq('match_id', matchId)
        .eq('user_id', userId);

      if (error) {
        if (error.code === 'PGRST204' || error.code === '42703') {
          showToast('Aplique a migration 00012 no Supabase para habilitar controle de pagamento.');
          return;
        }
        throw error;
      }

      // Sincroniza automaticamente com o Livro Caixa da Pelada
      const targetMatch = matches.find(m => m.id === matchId);
      const targetPlayer = targetMatch?.players.find(p => p.userId === userId);
      if (targetMatch && targetMatch.pricePerPlayer > 0) {
        if (paid) {
          const { data: existingTx } = await supabase
            .from('cash_transactions')
            .select('id')
            .eq('match_id', matchId)
            .eq('user_id', userId)
            .eq('category', 'Avulso')
            .limit(1);

          if (!existingTx || existingTx.length === 0) {
            await supabase.from('cash_transactions').insert([
              {
                type: 'income',
                category: 'Avulso',
                description: `Avulso — ${targetPlayer?.name || 'Jogador'} (${targetMatch.title})`,
                amount: targetMatch.pricePerPlayer,
                date: targetMatch.date,
                match_id: matchId,
                user_id: userId,
                created_by: currentUser.id,
              },
            ]);
          }
        } else {
          await supabase
            .from('cash_transactions')
            .delete()
            .eq('match_id', matchId)
            .eq('user_id', userId)
            .eq('category', 'Avulso');
        }
      }

      setMatches(prev => prev.map(m => m.id !== matchId ? m : {
        ...m,
        players: m.players.map(p => p.userId === userId ? { ...p, paid } : p)
      }));
      showToast(paid ? 'Pagamento confirmado e lançado no Caixa! 💰' : 'Pagamento desmarcado e estornado do Caixa.');
    } catch (error) {
      console.error('Erro ao atualizar pagamento:', error);
      showToast('Erro ao atualizar status de pagamento.');
    }
  };

  const handleUserMonthlyChanged = (userId: string, isMonthly: boolean) => {
    setAllUsers(prev =>
      prev[userId] ? { ...prev, [userId]: { ...prev[userId], isMonthly } } : prev
    );
    if (currentUser && currentUser.id === userId) {
      const updated = { ...currentUser, isMonthly };
      setCurrentUser(updated);
      localStorage.setItem('futsalbado_user', JSON.stringify(updated));
    }
    setMatches(prev =>
      prev.map(m => ({
        ...m,
        players: m.players.map(p => (p.userId === userId ? { ...p, isMonthly } : p)),
      }))
    );
  };

  const openGuestModal = (matchId: string) => {
    setGuestMatchId(matchId);
    setIsGuestModalOpen(true);
    if (currentUser?.isAdmin) {
      fetchAllUsers();
    }
  };

  const handleAddExistingGuest = async (userId: string) => {
    if (!guestMatchId || !currentUser) return;
    const match = matches.find(m => m.id === guestMatchId);
    if (!match) return;

    const confirmedCount = match.players.filter(p => p.status === 'confirmado').length;
    if (confirmedCount >= match.maxPlayers) {
      showToast('Vagas esgotadas! 🚫');
      setIsGuestModalOpen(false);
      return;
    }

    if (match.players.some(p => p.userId === userId)) {
      showToast('Este jogador já está na partida! 🛑');
      return;
    }

    try {
      const { error: matchError } = await supabase
        .from('match_players')
        .insert([{
          match_id: guestMatchId,
          user_id: userId,
          status: 'confirmado',
          is_guest: true,
          invited_by: currentUser.id,
        }]);

      if (matchError) throw matchError;

      const addedUser = allUsers[userId];
      await clearMatchDraft(guestMatchId);
      showToast(`${addedUser?.name || 'Jogador'} adicionado como convidado! 🎟️`);
      setIsGuestModalOpen(false);
      setGuestMatchId(null);
      fetchMatches();
    } catch (error) {
      console.error('Erro ao adicionar jogador convidado:', error);
      showToast('Erro ao adicionar jogador à partida.');
    }
  };

  const handleAddRentedGoalie = async (matchId: string) => {
    try {
      showToast('Buscando Goleiro de Aluguel... 🧤');
      const match = matches.find(m => m.id === matchId);
      if (!match) return;

      const confirmedCount = match.players.filter(p => p.status === 'confirmado').length;
      if (confirmedCount >= match.maxPlayers) {
        showToast('A partida já está lotada!');
        return;
      }

      const hasAp1 = match.players.some(p => p.name === 'Goleiro Ap 1');
      const hasAp2 = match.players.some(p => p.name === 'Goleiro Ap 2');

      if (hasAp1 && hasAp2) {
        showToast('O limite é de 2 Goleiros Ap por partida!');
        return;
      }

      const goalieName = !hasAp1 ? 'Goleiro Ap 1' : 'Goleiro Ap 2';
      const fakePhone = !hasAp1 ? '00000000001' : '00000000002';

      // Verifica se o Goleiro AP já existe na base de usuários
      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('phone', fakePhone)
        .single();

      let userId = existingUser?.id;

      if (!userId) {
        const { data: newUser, error: userError } = await supabase
          .from('users')
          .insert([{
            name: goalieName,
            phone: fakePhone,
            avatar: `https://api.dicebear.com/7.x/pixel-art/svg?seed=${goalieName.replace(/ /g, '')}&accessoriesProbability=50`,
            position: 'Goleiro',
            rating: 5,
            weight: 75
          }])
          .select()
          .single();

        if (userError) throw userError;
        userId = newUser.id;
      }

      // Adicionar na partida
      const { error: matchError } = await supabase
        .from('match_players')
        .insert([{
          match_id: matchId,
          user_id: userId,
          status: 'confirmado'
        }]);

      if (matchError) {
        if (matchError.code === '23505') {
          showToast(`O ${goalieName} já está nesta partida.`);
          return;
        }
        throw matchError;
      }

      await clearMatchDraft(matchId);
      showToast(`${goalieName} convocado para o jogo! 🧤⚽`);
      fetchMatches();
    } catch (error) {
      console.error('Erro ao adicionar Goleiro AP:', error);
      showToast('Erro ao convocar Goleiro de Aluguel.');
    }
  };

  const handleRemoveRentedGoalie = async (matchId: string) => {
    try {
      const match = matches.find(m => m.id === matchId);
      if (!match) return;

      const ap2 = match.players.find(p => p.name === 'Goleiro Ap 2');
      const ap1 = match.players.find(p => p.name === 'Goleiro Ap 1');

      const goalieToRemove = ap2 || ap1;

      if (!goalieToRemove) {
        showToast('Não há Goleiros de Aluguel nesta partida!');
        return;
      }
      
      console.log('Tentando deletar:', goalieToRemove.userId, 'da partida:', matchId);

      const { error, count } = await supabase
        .from('match_players')
        .delete({ count: 'exact' })
        .eq('match_id', matchId)
        .eq('user_id', goalieToRemove.userId);

      console.log('Resultado do DB:', { error, count });

      if (error) throw error;
      
      if (count === 0) {
        showToast('Nenhuma linha foi afetada no banco. Possível bloqueio de permissão RLS.');
        return;
      }

      await clearMatchDraft(matchId);
      showToast(`${goalieToRemove.name} dispensado! 👋`);
      fetchMatches();
    } catch (error) {
      console.error('Erro ao remover Goleiro AP:', error);
      showToast('Erro ao dispensar o Goleiro.');
    }
  };

  const openRemoveGuestModal = (matchId: string) => {
    const match = matches.find(m => m.id === matchId);
    if (!match) return;
    
    const guestPlayers = match.players.filter(
      p => p.isGuest || p.name.includes('(Convidado)') || p.name.includes('(Bot)')
    );
    if (guestPlayers.length === 0) {
      showToast('Nenhum convidado para remover! 🤷');
      return;
    }

    setRemoveGuestMatchId(matchId);
    setIsRemoveGuestModalOpen(true);
  };

  const handleRemoveGuest = async (userId: string) => {
    if (!removeGuestMatchId) return;

    try {
      const { error, count } = await supabase
        .from('match_players')
        .delete({ count: 'exact' })
        .eq('match_id', removeGuestMatchId)
        .eq('user_id', userId);

      if (error) throw error;

      if (count === 0) {
        showToast('Apenas administradores ou o organizador podem remover convidados.');
        return;
      }

      await clearMatchDraft(removeGuestMatchId);
      showToast(`Convidado removido da lista! 🗑️`);
      setIsRemoveGuestModalOpen(false);
      setRemoveGuestMatchId(null);
      fetchMatches();
    } catch (error) {
      console.error('Erro ao remover convidado:', error);
      showToast('Erro ao remover convidado.');
    }
  };

  // Otimização crucial: Memoização da filtragem das partidas
  const filteredMatches = useMemo(() => {
    const query = debouncedSearchQuery.toLowerCase();
    const now = new Date();
    // Definimos hoje como meia-noite para garantir que jogos de hoje ainda apareçam
    now.setHours(0, 0, 0, 0);

    return matches
      .filter(match => {
        // 1. Ocultar partidas já finalizadas independente da data
        if (match.status === 'finished') return false;

        // 2. Filtro de Data (Somente jogos futuros ou de hoje)
        const matchDate = new Date(match.date + 'T23:59:59');
        if (matchDate < now && match.status !== 'open') return false;

        // 2. Filtro de Busca (Se houver query)
        if (!query) return true;

        const [y, m, d] = match.date.split('-');
        const formattedDate = `${d}/${m}/${y}`;
        return (
          match.title.toLowerCase().includes(query) ||
          match.location.toLowerCase().includes(query) ||
          match.date.includes(query) ||
          formattedDate.includes(query)
        );
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()); // Ordenar por proximidade
  }, [matches, debouncedSearchQuery]);

  if (!currentUser) {
    return <Login onLogin={handleLogin} pendingInvite={pendingInvite} />;
  }

  const isGuest = currentUser.id.startsWith('guest_');

  return (
    <div className="min-h-screen pb-20 bg-[#f8f9fa] dark:bg-[#121212] transition-colors duration-300">
        <Navbar 
          user={currentUser}
          theme={theme}
          onToggleTheme={toggleTheme}
          onEditProfile={() => setIsProfileModalOpen(true)}
          onShowRanking={() => {
            fetchRankingUsers();
            setIsRankingModalOpen(true);
          }} 
          onShowHistory={() => {
            fetchHistoryMatches();
            setIsHistoryModalOpen(true);
          }} 
          onShowCashbox={() => {
            fetchAllUsers();
            setIsCashboxModalOpen(true);
          }}
          onOpenPendingRatings={() => setIsPendingRatingsModalOpen(true)}
          pendingRatingsCount={pendingMatchesToRate.length}
          onLogout={handleLogout}
          onAdminResetPassword={() => setIsAdminResetPasswordOpen(true)}
        />


      <main className="max-w-4xl mx-auto px-4 pt-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
          <div>
            <h2 className="text-3xl font-black text-gray-900 dark:text-white uppercase italic tracking-tighter">Agenda de Jogos</h2>
            <p className="text-gray-500 dark:text-gray-400 text-sm font-bold uppercase tracking-wider">Garanta sua vaga na quadra</p>
          </div>
          {currentUser?.isAdmin && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="hidden md:flex bg-[#f16d22] hover:bg-[#d95d1b] text-white px-6 py-3 rounded-xl font-black uppercase italic text-sm transition shadow-lg shadow-orange-900/10 items-center gap-2 transform active:scale-95"
            >
              <span>+</span> Novo Jogo
            </button>
          )}
        </div>

        <div className="mb-8 relative group">
          <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none">
            <svg className="h-5 w-5 text-gray-400 group-focus-within:text-[#f16d22] transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            type="text"
            placeholder="Buscar por nome do jogo, local ou data..."
            className="block w-full pl-12 pr-4 py-4 bg-white dark:bg-[#1e1e1e] border-2 border-gray-200 dark:border-[#2a2a2a] rounded-[1.5rem] focus:ring-4 focus:ring-[#f16d22]/10 focus:border-[#f16d22] outline-none transition-all font-bold text-gray-900 dark:text-white shadow-sm placeholder:text-gray-300 dark:placeholder:text-gray-600 placeholder:font-medium"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery !== debouncedSearchQuery && (
            <div className="absolute right-4 top-1/2 -translate-y-1/2">
              <div className="w-4 h-4 border-2 border-[#f16d22] border-t-transparent rounded-full animate-spin"></div>
            </div>
          )}
        </div>

        <div className="grid gap-6">
          {filteredMatches.map(match => (
            <MatchCard
              key={match.id}
              match={match}
              onJoin={() => joinMatch(match.id)}
              onEdit={() => {
                setEditingMatch(match);
                setIsModalOpen(true);
              }}
              onDelete={() => handleDeleteMatch(match.id)}
              onAddMockPlayer={() => openGuestModal(match.id)}
              onRemoveMockPlayer={() => openRemoveGuestModal(match.id)}
              onAddRentedGoalie={() => handleAddRentedGoalie(match.id)}
              onRemoveRentedGoalie={() => handleRemoveRentedGoalie(match.id)}
              onDraftSaved={() => fetchMatches()}
              onFinishMatch={() => setFinishingMatchId(match.id)}
              onTogglePaid={(userId, paid) => handleTogglePaid(match.id, userId, paid)}
              isJoined={match.players.some(p => p.userId === currentUser.id && p.status === 'confirmado')}
              isHighlighted={highlightedMatchId === match.id}
              currentUserId={currentUser.id}
              allUsers={allUsers}
            />
          ))}

          {filteredMatches.length === 0 && (
            <div className="text-center py-20 bg-white dark:bg-[#1e1e1e] rounded-[2rem] shadow-sm border-2 border-dashed border-gray-100 dark:border-[#2a2a2a] animate-in fade-in duration-500">
              <div className="w-20 h-20 bg-gray-50 dark:bg-[#2a2a2a] rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-10 h-10 text-gray-300 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <p className="text-gray-500 font-bold uppercase italic tracking-wider">
                {searchQuery ? 'Nenhum resultado para sua busca.' : 'Nenhuma pelada marcada para os próximos dias.'}
              </p>
            </div>
          )}
        </div>
        <footer className="mt-12 pb-6 text-center">
          <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 dark:text-gray-600">
            Futsalbado • v{__APP_VERSION__}
          </p>
        </footer>
      </main>

      <div className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-[100] transition-all duration-500 transform w-[90%] max-w-sm ${toast.visible ? 'translate-y-0 opacity-100' : 'translate-y-12 opacity-0 pointer-events-none'}`}>
        <div className="bg-gray-900 dark:bg-white text-white dark:text-black px-6 py-4 rounded-2xl shadow-2xl flex items-center justify-center gap-3 border-b-4 border-[#f16d22] w-full">
          <span className="text-xl shrink-0">⚽</span>
          <p className="font-black uppercase italic text-xs sm:text-sm tracking-tight text-center">{toast.message}</p>
        </div>
      </div>

      {finishingMatchId && (
        <FinishMatchModal
          onClose={() => setFinishingMatchId(null)}
          onSubmit={handleFinishMatch}
        />
      )}

      {isHistoryModalOpen && (
        <HistoryModal
          matches={historyMatches}
          currentUserId={currentUser.id}
          allUsers={allUsers}
          onClose={() => setIsHistoryModalOpen(false)}
          isLoading={isHistoryLoading}
        />
      )}



      {isModalOpen && currentUser?.isAdmin && (
        <MatchModal
          onClose={() => {
            setIsModalOpen(false);
            setEditingMatch(null);
          }}
          onSubmit={handleSaveMatch}
          initialData={editingMatch || undefined}
        />
      )}

      {isProfileModalOpen && (
        <ProfileModal
          user={currentUser}
          onClose={() => setIsProfileModalOpen(false)}
          onSave={handleUpdateProfile}
        />
      )}

      {isRankingModalOpen && (
        <RankingModal
          users={Object.values(allUsers)}
          onClose={() => setIsRankingModalOpen(false)}
          isLoading={isRankingLoading}
        />
      )}


      {isPendingRatingsModalOpen && (
        <PendingRatingsModal
          matches={pendingMatchesToRate}
          currentUser={currentUser}
          allUsers={allUsers}
          onClose={() => setIsPendingRatingsModalOpen(false)}
          onRatingsSubmitted={() => {
            if (currentUser) checkPendingRatings(currentUser.id);
            fetchMatches(); // Re-fetch matches to update player ratings
          }}
        />

      )}

      {currentUser?.isAdmin && (
        <div className="fixed bottom-8 right-6 z-40 md:hidden">
          <button
            onClick={() => setIsModalOpen(true)}
            className="bg-[#f16d22] w-16 h-16 rounded-2xl shadow-2xl text-white text-3xl flex items-center justify-center hover:scale-110 transition-transform active:scale-95 border-4 border-white dark:border-[#121212]"
          >
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 4v16m8-8H4" />
            </svg>
          </button>
        </div>
      )}

      {isGuestModalOpen && guestMatchId && (() => {
        const guestMatch = matches.find(m => m.id === guestMatchId);
        if (!guestMatch) return null;
        return (
          <AddGuestModal
            match={guestMatch}
            currentUser={currentUser}
            registeredUsers={Object.values(allUsers)}
            isLoadingUsers={isRankingLoading}
            onClose={() => {
              setIsGuestModalOpen(false);
              setGuestMatchId(null);
            }}
            onAddExistingUser={handleAddExistingGuest}
          />
        );
      })()}

      {isRemoveGuestModalOpen && removeGuestMatchId && (
        <RemoveGuestModal
          guests={
            matches
              .find(m => m.id === removeGuestMatchId)
              ?.players.filter(p => p.isGuest || p.name.includes('(Convidado)') || p.name.includes('(Bot)')) || []
          }
          onClose={() => {
            setIsRemoveGuestModalOpen(false);
            setRemoveGuestMatchId(null);
          }}
          onSelectGuest={handleRemoveGuest}
        />
      )}

      {isAdminResetPasswordOpen && currentUser?.isAdmin && (
        <AdminResetPasswordModal
          onClose={() => setIsAdminResetPasswordOpen(false)}
        />
      )}

      {isCashboxModalOpen && (
        <CashboxModal
          currentUser={currentUser}
          users={Object.values(allUsers)}
          onClose={() => setIsCashboxModalOpen(false)}
          onUserMonthlyChanged={handleUserMonthlyChanged}
        />
      )}
    </div>
  );
};

export default App;
