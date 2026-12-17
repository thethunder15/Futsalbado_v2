
export interface User {
  id: string;
  name: string;
  phone: string;
  avatar: string;
  rating: number; // 1-5
  position: 'Goleiro' | 'Zagueiro' | 'Lateral' | 'Meio' | 'Atacante';
  weight?: number; // Peso em kg
  isAdmin?: boolean;
  isMonthly?: boolean;
}

export interface PlayerEntry {
  userId: string;
  name: string;
  status: 'confirmado' | 'pendente' | 'ausente';
  joinedAt: number;
  position?: User['position'];
  rating?: number; // 1-5
  weight?: number; // Peso em kg
  avatar?: string;
  paid?: boolean;
  isGuest?: boolean;
  invitedBy?: string;
  isMonthly?: boolean;
}

export interface Match {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  locationUri?: string;
  pixKey?: string;
  maxPlayers: number;
  pricePerPlayer: number;
  players: PlayerEntry[];
  organizerId: string;
  description: string;
  draft?: TeamDraft | null;
  status?: 'open' | 'finished';
  scoreAmarelo?: number;
  scoreLaranja?: number;
}

export interface TeamDraft {
  id?: string;
  teamAmarelo: string[];
  teamLaranja: string[];
  justification: string;
}

export interface PlayerRating {
  id?: string;
  matchId: string;
  raterId: string;
  ratedId: string;
  rating: number;
  createdAt?: string;
}

export interface CashTransaction {
  id: string;
  type: 'income' | 'expense';
  category: string;
  description: string;
  amount: number;
  date: string;
  matchId?: string | null;
  userId?: string | null;
  createdBy?: string | null;
  createdAt?: string;
}
