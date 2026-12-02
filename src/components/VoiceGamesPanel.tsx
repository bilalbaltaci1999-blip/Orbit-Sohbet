import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box,
  CircleDot,
  Dices,
  Gamepad2,
  Grid3x3,
  Layers,
  RotateCcw,
  Scissors,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { wsClient } from '../client/wsClient.ts';
import type {
  ConnectFourGameState,
  DiceDuelGameState,
  MemoryMatchGameState,
  Orbit3DGameState,
  RpsChoice,
  RpsGameState,
  TicTacToeGameState,
  VoiceGameState,
  VoiceGameType,
} from '../shared/types.ts';
import { Orbit3DGameCanvas } from './Orbit3DGameCanvas.tsx';

const GAME_CARDS: Array<{
  type: VoiceGameType;
  title: string;
  subtitle: string;
  playersLabel: string;
  icon: typeof Grid3x3;
  accent: string;
}> = [
  {
    type: 'orbit_3d',
    title: 'Yörünge Koşucusu 3D',
    subtitle: 'Üç boyutlu uzay tünelinde gemiyi yönlendir, halkaları geç ve oda liderliğine yüksel.',
    playersLabel: '3D · Canlı Skor',
    icon: Box,
    accent: 'text-[#38BDF8] border-[#38BDF8]/30 bg-[#38BDF8]/10',
  },
  {
    type: 'connect_four',
    title: 'Dörtlü Sıra (7×6)',
    subtitle: 'Disklerini sütunlara bırak; yatay, dikey veya çapraz 4 taşı ilk hizalayan kazanır.',
    playersLabel: '2 Oyuncu',
    icon: CircleDot,
    accent: 'text-[#F59E0B] border-[#F59E0B]/30 bg-[#F59E0B]/10',
  },
  {
    type: 'memory_match',
    title: 'Hafıza Arenası',
    subtitle: '4×4 kart ızgarasından eşleşen çiftleri sırayla bul, en yüksek puanı topla.',
    playersLabel: '1–4 Oyuncu',
    icon: Layers,
    accent: 'text-[#EC4899] border-[#EC4899]/30 bg-[#EC4899]/10',
  },
  {
    type: 'tic_tac_toe',
    title: 'XOX · Strateji Düellosu',
    subtitle: '3×3 ızgarada sırayla hamle yap, üçlüyü ilk tamamlayan kazanır.',
    playersLabel: '2 Oyuncu',
    icon: Grid3x3,
    accent: 'text-[#C084FC] border-[#A855F7]/30 bg-[#7C3AED]/10',
  },
  {
    type: 'rps',
    title: 'Taş · Kağıt · Makas',
    subtitle: 'Gizli seçimini yap, iki taraf da seçtiğinde tur otomatik açılır.',
    playersLabel: '2 Oyuncu',
    icon: Scissors,
    accent: 'text-[#60A5FA] border-[#60A5FA]/30 bg-[#60A5FA]/10',
  },
  {
    type: 'dice_duel',
    title: 'Zar Düellosu (1–100)',
    subtitle: 'Odadaki herkes şansını dener, en yüksek zarı atan lider olur.',
    playersLabel: 'Çok Oyunculu',
    icon: Dices,
    accent: 'text-[#22C55E] border-[#22C55E]/30 bg-[#22C55E]/10',
  },
];

const RPS_OPTIONS: Array<{ key: RpsChoice; label: string; emoji: string }> = [
  { key: 'rock', label: 'Taş', emoji: '🪨' },
  { key: 'paper', label: 'Kağıt', emoji: '📄' },
  { key: 'scissors', label: 'Makas', emoji: '✂️' },
];

const GAME_TITLES: Record<VoiceGameType, string> = {
  orbit_3d: 'Yörünge Koşucusu 3D',
  connect_four: 'Dörtlü Sıra (7×6)',
  memory_match: 'Hafıza Arenası',
  tic_tac_toe: 'XOX · Strateji Düellosu',
  rps: 'Taş · Kağıt · Makas',
  dice_duel: 'Zar Düellosu',
};

export function VoiceGamesPanel({ roomId }: { roomId: string }) {
  const { profile: me } = useAuth();
  const [gameState, setGameState] = useState<VoiceGameState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiFetch<{ gameState?: VoiceGameState | null }>(`/voice-rooms/${roomId}/collab`)
      .then((res) => {
        if (!cancelled) {
          setGameState(res.gameState ?? null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  useEffect(() => {
    return wsClient.onEvent((ev) => {
      if (ev.type === 'voice:game_state' && String(ev.payload.roomId || '') === roomId) {
        setGameState((ev.payload.gameState as VoiceGameState | null) ?? null);
      }
    });
  }, [roomId]);

  const startGame = (gameType: VoiceGameType) => {
    wsClient.send('voice:game_start', { roomId, gameType });
  };

  const resetGame = () => {
    wsClient.send('voice:game_reset', { roomId, gameType: gameState?.gameType });
  };

  const closeGame = () => {
    wsClient.send('voice:game_close', { roomId });
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center py-10 text-xs text-[#A1A1B5]">
        Oyun salonu hazırlanıyor...
      </div>
    );
  }

  if (!gameState) {
    return (
      <div className="max-w-4xl mx-auto space-y-4 py-1">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold font-display flex items-center gap-2 text-[#F8FAFC]">
              <Gamepad2 className="w-4 h-4 text-[#A855F7]" />
              Sesli Oda Oyun Salonu
            </h3>
            <p className="text-xs text-[#A1A1B5]">
              Sohbet ederken odadaki arkadaşlarınla 2D veya 3D gerçek zamanlı oyun başlat.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {GAME_CARDS.map((card, idx) => {
            const Icon = card.icon;
            return (
              <motion.button
                key={card.type}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, delay: idx * 0.03 }}
                whileTap={{ scale: 0.985 }}
                onClick={() => startGame(card.type)}
                className="text-left p-3.5 rounded-xl border border-[#29293D] bg-[#151522] hover:border-[#A855F7]/50 hover:bg-[#19192A] transition-colors flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className={`w-9 h-9 rounded-lg border flex items-center justify-center ${card.accent}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-[#F8FAFC]">{card.title}</h4>
                    <p className="text-[11px] text-[#A1A1B5] leading-relaxed">{card.subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#29293D]/80 text-[11px]">
                  <span className="text-[#A1A1B5] inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {card.playersLabel}
                  </span>
                  <span className="font-semibold text-[#C084FC]">Başlat →</span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      key={gameState.gameType}
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.16 }}
      className={`${
        gameState.gameType === 'orbit_3d' ? 'max-w-3xl' : 'max-w-2xl'
      } mx-auto rounded-xl border border-[#29293D] bg-[#151522] p-3.5 sm:p-4 space-y-4`}
    >
      {/* Game Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b border-[#29293D]">
        <div className="flex items-center gap-2">
          <Gamepad2 className="w-4 h-4 text-[#A855F7]" />
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-[#F8FAFC]">
              {GAME_TITLES[gameState.gameType]}
            </h4>
            <p className="text-[11px] text-[#A1A1B5]">Odadaki tüm katılımcılarla canlı senkronize</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={resetGame}
            className="h-8 px-2.5 rounded-lg bg-[#19192A] hover:bg-[#222238] border border-[#29293D] text-xs font-medium text-[#F8FAFC] inline-flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Sıfırla
          </button>
          <button
            type="button"
            onClick={closeGame}
            className="h-8 px-2.5 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-xs font-medium text-[#EF4444] inline-flex items-center gap-1.5 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Kapat
          </button>
        </div>
      </div>

      {gameState.gameType === 'orbit_3d' && (
        <Orbit3DView state={gameState} myUserId={me?.userId} roomId={roomId} />
      )}

      {gameState.gameType === 'connect_four' && (
        <ConnectFourView state={gameState} myUserId={me?.userId} roomId={roomId} />
      )}

      {gameState.gameType === 'memory_match' && (
        <MemoryMatchView state={gameState} myUserId={me?.userId} roomId={roomId} />
      )}

      {gameState.gameType === 'tic_tac_toe' && (
        <TicTacToeView state={gameState} myUserId={me?.userId} roomId={roomId} />
      )}

      {gameState.gameType === 'rps' && (
        <RpsView state={gameState} myUserId={me?.userId} roomId={roomId} />
      )}

      {gameState.gameType === 'dice_duel' && (
        <DiceDuelView state={gameState} myUserId={me?.userId} roomId={roomId} />
      )}
    </motion.div>
  );
}

function Orbit3DView({
  state,
  myUserId,
  roomId,
}: {
  state: Orbit3DGameState;
  myUserId?: string;
  roomId: string;
}) {
  const bestRoomScore = state.entries[0]?.bestScore || 0;

  return (
    <div className="space-y-3.5">
      <Orbit3DGameCanvas
        bestRoomScore={bestRoomScore}
        onScoreSubmit={(score, rings) => {
          wsClient.send('voice:game_move', {
            roomId,
            action: 'submit_score',
            score,
            rings,
          });
        }}
      />

      <div className="rounded-xl border border-[#29293D] bg-[#10111B] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#F8FAFC] inline-flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-[#F59E0B]" />
            Oda 3D Liderlik Tablosu
          </span>
          {state.entries.length > 0 && (
            <button
              type="button"
              onClick={() => wsClient.send('voice:game_move', { roomId, action: 'clear_scores' })}
              className="text-[11px] text-[#A1A1B5] hover:text-white"
            >
              Skorları Temizle
            </button>
          )}
        </div>

        {state.entries.length === 0 ? (
          <p className="text-[11px] text-[#A1A1B5] py-2">
            Henüz skor kaydedilmedi. Uçuşu başlatıp ilk rekoru sen kır!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {state.entries.map((entry, idx) => (
              <div
                key={entry.userId}
                className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs ${
                  idx === 0
                    ? 'border-[#F59E0B]/45 bg-[#F59E0B]/10'
                    : entry.userId === myUserId
                    ? 'border-[#A855F7]/45 bg-[#7C3AED]/10'
                    : 'border-[#29293D] bg-[#151522]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-bold text-[#A1A1B5] tabular-nums">#{idx + 1}</span>
                  <span className="font-semibold text-[#F8FAFC] truncate">{entry.displayName}</span>
                </div>
                <div className="text-right shrink-0 font-mono tabular-nums">
                  <span className="font-bold text-[#C084FC]">{entry.bestScore.toLocaleString('tr-TR')}</span>
                  <span className="text-[10px] text-[#38BDF8] ml-1.5">({entry.rings} halka)</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ConnectFourView({
  state,
  myUserId,
  roomId,
}: {
  state: ConnectFourGameState;
  myUserId?: string;
  roomId: string;
}) {
  const mySide =
    state.players.R?.userId === myUserId ? 'R' : state.players.Y?.userId === myUserId ? 'Y' : null;
  const canJoinSeat = !mySide && (!state.players.R || !state.players.Y);
  const isMyTurn = !state.winner && mySide === state.turn;

  const dropColumn = (column: number) => {
    if (state.winner) return;
    if (!isMyTurn && !canJoinSeat) return;
    wsClient.send('voice:game_move', { roomId, column });
  };

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div
          className={`p-2.5 rounded-xl border ${
            state.turn === 'R' && !state.winner
              ? 'border-[#EF4444] bg-[#EF4444]/15'
              : 'border-[#29293D] bg-[#10111B]'
          }`}
        >
          <p className="text-[11px] text-[#A1A1B5] flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] inline-block" />
            Kırmızı Taraf
          </p>
          <p className="font-bold text-[#F8FAFC] truncate mt-0.5">
            {state.players.R?.displayName || 'Bekleniyor'}
          </p>
        </div>
        <div
          className={`p-2.5 rounded-xl border ${
            state.turn === 'Y' && !state.winner
              ? 'border-[#F59E0B] bg-[#F59E0B]/15'
              : 'border-[#29293D] bg-[#10111B]'
          }`}
        >
          <p className="text-[11px] text-[#A1A1B5] flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FACC15] inline-block" />
            Sarı Taraf
          </p>
          <p className="font-bold text-[#F8FAFC] truncate mt-0.5">
            {state.players.Y?.displayName || 'Bekleniyor'}
          </p>
        </div>
      </div>

      {canJoinSeat && !state.winner && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => wsClient.send('voice:game_move', { roomId, action: 'join_side' })}
            className="h-8 px-3.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
          >
            Oyuna Katıl ({!state.players.R ? 'Kırmızı' : 'Sarı'} Taraf)
          </button>
        </div>
      )}

      {/* 7x6 Interactive Grid */}
      <div className="max-w-[360px] mx-auto p-2.5 rounded-xl bg-[#0D0E18] border border-[#29293D]">
        <div className="grid grid-cols-7 gap-1.5 mb-2">
          {Array.from({ length: 7 }).map((_, col) => {
            const colFull = state.board[col] !== null;
            const clickable = !colFull && !state.winner && (isMyTurn || canJoinSeat);
            return (
              <button
                key={col}
                type="button"
                disabled={!clickable}
                onClick={() => dropColumn(col)}
                className={`h-7 rounded-md text-[11px] font-mono font-bold transition-colors ${
                  clickable
                    ? 'bg-[#19192A] hover:bg-[#7C3AED] text-[#C084FC] hover:text-white border border-[#29293D]'
                    : 'bg-[#10111B] text-[#6E6E85] opacity-50'
                }`}
              >
                ↓
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {state.board.map((cell, idx) => {
            const col = idx % 7;
            const colFull = state.board[col] !== null;
            const clickable = !colFull && !state.winner && (isMyTurn || canJoinSeat);
            const isWin = state.winningCells?.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={!clickable}
                onClick={() => dropColumn(col)}
                aria-label={`Sütun ${col + 1}`}
                className={`aspect-square rounded-full border flex items-center justify-center transition-transform ${
                  isWin ? 'ring-2 ring-emerald-400 scale-105' : ''
                } ${
                  cell === 'R'
                    ? 'bg-[#EF4444] border-[#FCA5A5]/60'
                    : cell === 'Y'
                    ? 'bg-[#FACC15] border-[#FEF08A]/60'
                    : 'bg-[#151522] border-[#29293D]'
                }`}
              />
            );
          })}
        </div>
      </div>

      <p className="text-center text-xs font-medium text-[#A1A1B5]">
        {state.winner === 'draw' ? (
          <span className="text-[#F59E0B] font-bold">Oyun berabere bitti!</span>
        ) : state.winner ? (
          <span className="text-[#22C55E] font-bold inline-flex items-center gap-1.5">
            <Trophy className="w-4 h-4" />
            {state.players[state.winner]?.displayName || (state.winner === 'R' ? 'Kırmızı' : 'Sarı')} kazandı!
          </span>
        ) : isMyTurn ? (
          <span className="text-[#C084FC] font-semibold">
            Sıra sizde ({mySide === 'R' ? 'Kırmızı' : 'Sarı'})
          </span>
        ) : (
          <span>
            Sıra {state.players[state.turn]?.displayName || (state.turn === 'R' ? 'Kırmızı' : 'Sarı')} oyuncusunda
          </span>
        )}
      </p>
    </div>
  );
}

function MemoryMatchView({
  state,
  myUserId,
  roomId,
}: {
  state: MemoryMatchGameState;
  myUserId?: string;
  roomId: string;
}) {
  useEffect(() => {
    if (state.pendingMismatch.length !== 2) return;
    if (myUserId && state.turnUserId !== myUserId) return;
    const t = window.setTimeout(() => {
      wsClient.send('voice:game_move', { roomId, action: 'clear_mismatch' });
    }, 950);
    return () => window.clearTimeout(t);
  }, [state.pendingMismatch.length, state.turnUserId, myUserId, roomId]);

  const isMyTurn = !state.winnerNames && (!state.turnUserId || state.turnUserId === myUserId);
  const activePlayer = state.players.find((p) => p.userId === state.turnUserId);

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {state.players.map((p) => {
            const isTurn = !state.winnerNames && p.userId === state.turnUserId;
            return (
              <div
                key={p.userId}
                className={`px-2.5 py-1 rounded-lg border flex items-center gap-2 ${
                  isTurn
                    ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#F8FAFC]'
                    : 'border-[#29293D] bg-[#10111B] text-[#A1A1B5]'
                }`}
              >
                <span className="font-semibold truncate max-w-[110px]">{p.displayName}</span>
                <span className="font-mono font-bold text-[#C084FC] tabular-nums">
                  {state.scores[p.userId] || 0}
                </span>
              </div>
            );
          })}
        </div>
        <span className="text-[11px] text-[#A1A1B5]">
          {state.winnerNames
            ? `Kazanan: ${state.winnerNames.join(', ')}`
            : isMyTurn
            ? 'Sıra sende! 2 kart aç'
            : `Sıra: ${activePlayer?.displayName || 'Oyuncu'}`}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-2 max-w-[320px] mx-auto">
        {state.cards.map((card, idx) => {
          const isRevealed = Boolean(card.matchedBy) || state.revealedIndices.includes(idx);
          const isMismatch = state.pendingMismatch.includes(idx);
          const clickable = !isRevealed && !state.winnerNames && isMyTurn && state.pendingMismatch.length === 0;
          return (
            <button
              key={card.id}
              type="button"
              disabled={!clickable}
              onClick={() => wsClient.send('voice:game_move', { roomId, cardIndex: idx })}
              className={`aspect-square rounded-xl border text-xl font-bold flex items-center justify-center transition-colors ${
                card.matchedBy
                  ? 'border-[#22C55E]/50 bg-[#22C55E]/15 text-white'
                  : isMismatch
                  ? 'border-[#EF4444]/60 bg-[#EF4444]/15 text-white'
                  : isRevealed
                  ? 'border-[#A855F7] bg-[#7C3AED]/20 text-white'
                  : clickable
                  ? 'border-[#29293D] bg-[#10111B] hover:border-[#A855F7]/60 hover:bg-[#19192A] text-[#6E6E85]'
                  : 'border-[#29293D] bg-[#10111B]/70 text-[#6E6E85]'
              }`}
            >
              {isRevealed ? card.symbol : '?'}
            </button>
          );
        })}
      </div>

      {state.winnerNames && (
        <div className="p-2.5 rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/10 text-center text-xs font-bold text-[#22C55E]">
          Tebrikler! {state.winnerNames.join(' & ')} oyunu kazandı!
        </div>
      )}
    </div>
  );
}

function TicTacToeView({
  state,
  myUserId,
  roomId,
}: {
  state: TicTacToeGameState;
  myUserId?: string;
  roomId: string;
}) {
  const mySide =
    state.players.X?.userId === myUserId ? 'X' : state.players.O?.userId === myUserId ? 'O' : null;
  const canJoinSeat = !mySide && (!state.players.X || !state.players.O);
  const isMyTurn = !state.winner && mySide === state.turn;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div
          className={`p-3 rounded-xl border ${
            state.turn === 'X' && !state.winner
              ? 'border-[#A855F7] bg-[#7C3AED]/15'
              : 'border-[#29293D] bg-[#10111B]'
          }`}
        >
          <p className="text-[11px] text-[#A1A1B5]">Oyuncu X</p>
          <p className="font-bold text-[#F8FAFC] truncate mt-0.5">
            {state.players.X?.displayName || 'Bekleniyor (İlk hamlede atanır)'}
          </p>
        </div>
        <div
          className={`p-3 rounded-xl border ${
            state.turn === 'O' && !state.winner
              ? 'border-[#38BDF8] bg-[#38BDF8]/15'
              : 'border-[#29293D] bg-[#10111B]'
          }`}
        >
          <p className="text-[11px] text-[#A1A1B5]">Oyuncu O</p>
          <p className="font-bold text-[#F8FAFC] truncate mt-0.5">
            {state.players.O?.displayName || 'Bekleniyor'}
          </p>
        </div>
      </div>

      {canJoinSeat && !state.winner && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => wsClient.send('voice:game_move', { roomId, action: 'join_side' })}
            className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
          >
            Oyuna Katıl ({!state.players.X ? 'X' : 'O'} Tarafı)
          </button>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
        {state.board.map((cell, idx) => {
          const isWinCell = state.winningLine?.includes(idx);
          const clickable = !cell && !state.winner && (isMyTurn || (!mySide && canJoinSeat));
          return (
            <motion.button
              key={idx}
              type="button"
              whileTap={clickable ? { scale: 0.94 } : undefined}
              disabled={!clickable}
              onClick={() => wsClient.send('voice:game_move', { roomId, cellIndex: idx })}
              className={`aspect-square rounded-xl border text-2xl font-bold font-display flex items-center justify-center transition-colors ${
                isWinCell
                  ? 'border-[#22C55E] bg-[#22C55E]/20 text-[#22C55E]'
                  : cell === 'X'
                  ? 'border-[#A855F7]/50 bg-[#7C3AED]/15 text-[#C084FC]'
                  : cell === 'O'
                  ? 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8]'
                  : clickable
                  ? 'border-[#29293D] bg-[#10111B] hover:border-[#A855F7]/60 hover:bg-[#19192A]'
                  : 'border-[#29293D] bg-[#10111B]/60 opacity-80'
              }`}
            >
              {cell}
            </motion.button>
          );
        })}
      </div>

      <p className="text-center text-xs font-medium text-[#A1A1B5]">
        {state.winner === 'draw' ? (
          <span className="text-[#F59E0B] font-bold">Berabere bitti!</span>
        ) : state.winner ? (
          <span className="text-[#22C55E] font-bold inline-flex items-center gap-1.5">
            <Trophy className="w-4 h-4" />
            {state.players[state.winner]?.displayName || state.winner} kazandı!
          </span>
        ) : isMyTurn ? (
          <span className="text-[#C084FC] font-semibold">Hamle sırası sizde ({mySide})</span>
        ) : (
          <span>Sıra {state.players[state.turn]?.displayName || `${state.turn} oyuncusunda`}</span>
        )}
      </p>
    </div>
  );
}

function RpsView({
  state,
  myUserId,
  roomId,
}: {
  state: RpsGameState;
  myUserId?: string;
  roomId: string;
}) {
  const p0 = state.players[0];
  const p1 = state.players[1];
  const amIPlayer = (myUserId && p0?.userId === myUserId) || (myUserId && p1?.userId === myUserId);
  const canPick = !state.revealed && (amIPlayer || !p0 || !p1);
  const myPick = myUserId ? state.picks[myUserId] : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-[#A1A1B5]">
        <span className="font-mono tabular-nums">Tur #{state.round}</span>
        <span>Skor tablosu canlı güncellenir</span>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        {[p0, p1].map((player, idx) => {
          const pick = player ? state.picks[player.userId] : null;
          const pickMeta = RPS_OPTIONS.find((o) => o.key === pick);
          const showPick = state.revealed || (player?.userId === myUserId && pick);
          return (
            <div key={idx} className="p-3 rounded-xl border border-[#29293D] bg-[#10111B] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#F8FAFC] truncate">
                  {player?.displayName || `Oyuncu ${idx + 1} Bekleniyor`}
                </span>
                {player && (
                  <span className="font-mono font-bold text-[#C084FC] tabular-nums">
                    {state.scores[player.userId] || 0} puan
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#A1A1B5]">
                {!player
                  ? 'Seçim yapınca katılır'
                  : showPick && pickMeta
                  ? `Seçim: ${pickMeta.emoji} ${pickMeta.label}`
                  : pick
                  ? 'Seçimini yaptı (Gizli)'
                  : 'Seçim bekleniyor...'}
              </p>
            </div>
          );
        })}
      </div>

      {canPick && (
        <div className="grid grid-cols-3 gap-2.5">
          {RPS_OPTIONS.map((opt) => {
            const selected = myPick === opt.key;
            return (
              <motion.button
                key={opt.key}
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => wsClient.send('voice:game_move', { roomId, choice: opt.key })}
                className={`py-3.5 px-2 rounded-xl border flex flex-col items-center gap-1.5 text-xs font-semibold transition-colors ${
                  selected
                    ? 'border-[#A855F7] bg-[#7C3AED]/20 text-white'
                    : 'border-[#29293D] bg-[#10111B] hover:border-[#A855F7]/50 text-[#F8FAFC]'
                }`}
              >
                <span className="text-2xl">{opt.emoji}</span>
                <span>{opt.label}</span>
              </motion.button>
            );
          })}
        </div>
      )}

      {state.revealed && (
        <div className="p-3.5 rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/10 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-bold text-[#22C55E]">
            <Trophy className="w-4 h-4 shrink-0" />
            <span>{state.lastResult || 'Tur tamamlandı!'}</span>
          </div>
          <button
            type="button"
            onClick={() => wsClient.send('voice:game_move', { roomId, action: 'next_round' })}
            className="h-8 px-3.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-semibold transition-colors"
          >
            Sonraki Tur →
          </button>
        </div>
      )}
    </div>
  );
}

function DiceDuelView({
  state,
  myUserId,
  roomId,
}: {
  state: DiceDuelGameState;
  myUserId?: string;
  roomId: string;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={() => wsClient.send('voice:game_move', { roomId, action: 'roll' })}
          className="h-10 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
        >
          <Dices className="w-4 h-4" />
          Zar At (1–100)
        </button>

        {state.rolls.length > 0 && (
          <button
            type="button"
            onClick={() => wsClient.send('voice:game_move', { roomId, action: 'clear_rolls' })}
            className="h-9 px-3 rounded-xl bg-[#10111B] hover:bg-[#19192A] border border-[#29293D] text-xs text-[#A1A1B5] transition-colors"
          >
            Skorları Temizle
          </button>
        )}
      </div>

      {state.rolls.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#A1A1B5] border border-dashed border-[#29293D] rounded-xl">
          Henüz kimse zar atmadı. İlk zarı sen at!
        </div>
      ) : (
        <div className="space-y-2">
          {state.rolls.map((entry, idx) => (
            <div
              key={entry.userId}
              className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                idx === 0
                  ? 'border-[#22C55E]/40 bg-[#22C55E]/10'
                  : entry.userId === myUserId
                  ? 'border-[#A855F7]/40 bg-[#7C3AED]/10'
                  : 'border-[#29293D] bg-[#10111B]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-5 text-center font-mono font-bold text-[#A1A1B5] tabular-nums">#{idx + 1}</span>
                <span className="font-semibold text-[#F8FAFC] truncate">{entry.displayName}</span>
                <span className="text-[11px] text-[#A1A1B5] hidden sm:inline">· {entry.bonus}</span>
              </div>
              <span className="font-mono text-base font-bold text-[#C084FC] tabular-nums">{entry.roll}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
