import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Globe,
  Link2,
  Play,
  RefreshCw,
  Shield,
  Skull,
  Swords,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  OnlineConnectionStatus,
  OnlineModeRule,
  OnlineRoomInfo,
  PlayerIdentity,
  RemotePlayerSnapshot,
  RoomLedger,
  StarterSlot,
} from '../types/online';
import { PLAYER_BANNER_OPTIONS } from '../engine/factions';
import {
  deleteRoomLedger,
  exportRoomLedgerJson,
  listRoomLedgers,
  parseImportedRoomLedger,
  saveRoomLedger,
} from '../engine/onlineStorage';
import { usePlatformProfile } from '../utils/platform';
import keyartImg from '../assets/images/tropical_cove_keyart.webp';

const KEYART_IMAGE_SRC = keyartImg;

interface OnlineLobbyModalProps {
  identity: PlayerIdentity;
  onUpdateIdentity: (next: PlayerIdentity) => void;
  status: OnlineConnectionStatus;
  errorMsg: string | null;
  role: 'HOST' | 'CLIENT' | null;
  roomInfo: OnlineRoomInfo | null;
  players: RemotePlayerSnapshot[];
  starterSlots: StarterSlot[];
  initialRoomCode?: string;
  language?: 'tr' | 'en';
  onCreateRoom: (rule: OnlineModeRule, resumeRoomId?: string) => void;
  onJoinRoom: (roomCode: string) => void;
  onHostStartGame: () => void;
  onHostChangeRule: (rule: OnlineModeRule) => void;
  onDisconnect: () => void;
  onClose: () => void;
}

export const OnlineLobbyModal: React.FC<OnlineLobbyModalProps> = ({
  identity,
  onUpdateIdentity,
  status,
  errorMsg,
  role,
  roomInfo,
  players,
  starterSlots,
  initialRoomCode = '',
  language = 'tr',
  onCreateRoom,
  onJoinRoom,
  onHostStartGame,
  onHostChangeRule,
  onDisconnect,
  onClose,
}) => {
  const isEn = language === 'en';
  const { profile } = usePlatformProfile();
  const isMobilePortrait = profile === 'mobile-portrait';
  const isMobileLandscape = profile === 'mobile-landscape';

  const [tab, setTab] = useState<'HOST' | 'JOIN'>(initialRoomCode ? 'JOIN' : 'HOST');
  const [selectedRule, setSelectedRule] = useState<OnlineModeRule>('PVP');
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [savedRooms, setSavedRooms] = useState<RoomLedger[]>([]);
  const [copiedKind, setCopiedKind] = useState<'CODE' | 'LINK' | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [keyartError, setKeyartError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const refreshSavedRooms = async () => {
    const rooms = await listRoomLedgers();
    setSavedRooms(rooms);
  };

  useEffect(() => {
    void refreshSavedRooms();
  }, [status]);

  const copyText = async (text: string, kind: 'CODE' | 'LINK') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKind(kind);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKind(null);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  const handleExportRoom = (ledger: RoomLedger) => {
    const json = exportRoomLedgerJson(ledger);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tropik-ada-oda-${ledger.roomInfo.roomId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedRoomLedger(text);
      if (!parsed) {
        setImportNotice(isEn ? 'Invalid room ledger file.' : 'Geçersiz oda kayıt dosyası.');
        return;
      }
      await saveRoomLedger(parsed);
      await refreshSavedRooms();
      setImportNotice(
        isEn
          ? `Room ${parsed.roomInfo.roomId} imported.`
          : `Oda ${parsed.roomInfo.roomId} içe aktarıldı.`
      );
    } catch {
      setImportNotice(isEn ? 'Could not read file.' : 'Dosya okunamadı.');
    } finally {
      e.target.value = '';
    }
  };

  const isInLobbyOrConnecting =
    status === 'CONNECTING' || status === 'LOBBY' || status === 'RECONNECTING';

  const inviteUrl =
    roomInfo && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${roomInfo.roomId}`
      : '';

  const handleExitLobby = () => {
    if (isInLobbyOrConnecting) onDisconnect();
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isInLobbyOrConnecting) onDisconnect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isInLobbyOrConnecting, onDisconnect, onClose]);

  const activeRule = roomInfo ? roomInfo.rule : selectedRule;
  const totalSlotsToShow = Math.max(4, players.length);
  const emptyCount = isInLobbyOrConnecting
    ? Math.max(0, totalSlotsToShow - players.length)
    : 3;

  const displayedCode = roomInfo?.roomId || (tab === 'JOIN' && joinCode.trim() ? joinCode.trim() : '----');

  // Riveted Slate Metal Plaque matching menu_design_lobby_1797497300107.jpg
  const rivetedRoomPlaque = (
    <div className="relative mx-auto w-full max-w-[270px] tex-rivet-plaque rounded-sm px-6 py-3.5 text-center">
      {/* 4 Brass Corner Rivets */}
      <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-[#D9B15E] border border-[#5B4218] shadow" />
      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D9B15E] border border-[#5B4218] shadow" />
      <span className="absolute bottom-1.5 left-1.5 w-2 h-2 rounded-full bg-[#D9B15E] border border-[#5B4218] shadow" />
      <span className="absolute bottom-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D9B15E] border border-[#5B4218] shadow" />

      <div className="font-display text-3xl sm:text-4xl font-extrabold tracking-[0.18em] text-[#F5EFE0] drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]">
        {displayedCode}
      </div>
      <div className="font-serif-body text-[11px] uppercase tracking-[0.2em] text-[#D8CEB8] mt-1">
        {isEn ? 'ROOM CODE' : 'ODA KODU'}
      </div>
    </div>
  );

  // Ornamental Pointed Brass Start/Action CTA matching mockup bottom right button
  const brassNotchButton = (
    label: string,
    onClick: () => void,
    disabled = false,
    icon?: React.ReactNode
  ) => (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="relative w-full min-h-[48px] px-6 py-2.5 rounded-sm btn-brass disabled:opacity-45 disabled:cursor-not-allowed font-serif-body text-sm sm:text-base font-bold tracking-wider uppercase flex items-center justify-center gap-2 transition-transform active:scale-[0.985] cursor-pointer text-[#1F170B]"
    >
      <span
        aria-hidden="true"
        className="w-2.5 h-2.5 rotate-45 bg-[#E6BC5A] border border-[#6E4D16] shrink-0"
      />
      {icon}
      <span className="text-[#1D1508] drop-shadow-[0_1px_0_rgba(255,245,214,0.45)]">{label}</span>
      <span
        aria-hidden="true"
        className="w-2.5 h-2.5 rotate-45 bg-[#E6BC5A] border border-[#6E4D16] shrink-0"
      />
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 ui-scrim overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Online Lobby' : 'Online Lobi'}
    >
      {!keyartError && (
        <img
          src={KEYART_IMAGE_SRC}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setKeyartError(true)}
          className="pointer-events-none fixed inset-0 w-full h-full object-cover opacity-20"
        />
      )}

      <div
        className={`relative z-10 h-full w-full max-w-5xl mx-auto flex flex-col justify-center ${
          isMobileLandscape
            ? 'px-3 py-2 overflow-y-auto'
            : isMobilePortrait
            ? 'px-2.5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] overflow-y-auto'
            : 'px-6 py-6 overflow-hidden'
        }`}
      >
        {/* Outer Walnut Wood Frame with Brass Trim */}
        <div
          className={`relative w-full rounded-md bg-[#2A1F16] p-1 border-2 border-[#8F723B] shadow-[0_30px_80px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden ${
            isMobilePortrait ? '' : 'max-h-full'
          }`}
        >
          {/* Corner Brass Rivet Accents */}
          <span className="pointer-events-none absolute top-1 left-1 w-2 h-2 border-t-2 border-l-2 border-[#E2BA64] z-20" />
          <span className="pointer-events-none absolute top-1 right-1 w-2 h-2 border-t-2 border-r-2 border-[#E2BA64] z-20" />
          <span className="pointer-events-none absolute bottom-1 left-1 w-2 h-2 border-b-2 border-l-2 border-[#E2BA64] z-20" />
          <span className="pointer-events-none absolute bottom-1 right-1 w-2 h-2 border-b-2 border-r-2 border-[#E2BA64] z-20" />

          <div className="w-full h-full rounded-sm border border-[#5B4527] flex flex-col overflow-hidden bg-[#221F1B]">
            {/* Header Bar matching ONLINE LOBİ wood header */}
            <header className="h-12 sm:h-13 px-4 sm:px-5 tex-wood-bar border-b border-[#7D6336]/60 shrink-0 grid grid-cols-3 items-center">
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={handleExitLobby}
                  className="h-8 px-2.5 rounded-sm hover:bg-white/[0.08] border border-[#8E7342]/45 text-[#E8DCC2] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isEn ? 'Back' : 'Geri'}</span>
                </button>
              </div>

              <h2 className="font-display text-base sm:text-xl font-bold text-[#F5ECD5] tracking-[0.12em] text-center truncate uppercase">
                {isEn ? 'ONLINE LOBBY' : 'ONLINE LOBİ'}
              </h2>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleExitLobby}
                  aria-label={isEn ? 'Close Lobby' : 'Lobiyi Kapat'}
                  className="w-8 h-8 rounded-sm hover:bg-white/[0.08] text-[#C8B287] hover:text-[#FFF2D4] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </header>

            {errorMsg && (
              <div className="mx-4 mt-3 shrink-0 px-3.5 py-2.5 rounded-sm bg-rose-950/75 border border-rose-400/45 text-xs text-rose-100 flex items-center justify-between gap-3">
                <span className="truncate">{errorMsg}</span>
                {status === 'ERROR' && (
                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="px-3 py-1 rounded-sm bg-white/10 hover:bg-white/20 text-[#F6EFE0] font-semibold whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {isEn ? 'Reset' : 'Sıfırla'}
                  </button>
                )}
              </div>
            )}

            {status === 'CONNECTING' ? (
              <div className="flex-1 min-h-[320px] flex items-center justify-center p-6 tex-dark-leather">
                <div className="w-full max-w-md p-6 rounded-sm tex-card border border-[#8E713E]/60 flex flex-col items-center text-center gap-3">
                  <div className="w-12 h-12 rounded-sm bg-[#D4A449]/15 border border-[#D4A449]/40 flex items-center justify-center">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#EAB94A]" />
                  </div>
                  <div className="font-display text-base font-bold text-[#F6EFE0]">
                    {isEn ? 'Establishing P2P Connection...' : 'P2P Bağlantısı Kuruluyor...'}
                  </div>
                  <p className="text-xs text-[#C5BAA5] leading-relaxed">
                    {isEn
                      ? 'Opening direct WebRTC channel between browsers.'
                      : 'Tarayıcılar arası doğrudan WebRTC kanalı açılıyor.'}
                  </p>
                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="mt-1 h-10 px-5 rounded-sm bg-white/[0.08] hover:bg-white/[0.15] border border-[#D4A449]/30 text-xs font-semibold text-[#F6EFE0] cursor-pointer"
                  >
                    {isEn ? 'Cancel' : 'İptal Et'}
                  </button>
                </div>
              </div>
            ) : (
              /* 2-Column Signature Layout matching menu_design_lobby_1797497300107.jpg */
              <div
                className={`${
                  isMobilePortrait
                    ? 'flex flex-col'
                    : 'flex-1 min-h-0 grid grid-cols-12'
                }`}
              >
                {/* LEFT COLUMN: Walnut Wood Panel with Subtle Corner Parchment Map Flourishes */}
                <section
                  className={`${
                    isMobilePortrait
                      ? 'border-b border-[#7B6235]/60'
                      : 'col-span-6 border-r border-[#7B6235]/60 min-h-0 overflow-y-auto'
                  } relative tex-wood p-4 sm:p-5 flex flex-col gap-4 overflow-hidden`}
                >
                  {/* Subtle Aged Map Scrap Corners matching mockup */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 right-0 w-24 h-20 opacity-35 tex-parchment rounded-bl-full blur-[0.3px]"
                    style={{ clipPath: 'polygon(30% 0, 100% 0, 100% 100%, 60% 65%, 18% 45%)' }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 left-0 w-24 h-20 opacity-35 tex-parchment"
                    style={{ clipPath: 'polygon(0 25%, 42% 62%, 100% 100%, 0 100%)' }}
                  />

                  {/* KAPTAN ADI */}
                  <div className="relative z-10 space-y-1.5">
                    <label
                      htmlFor="captain-name"
                      className="block font-serif-body text-xs font-bold uppercase tracking-[0.1em] text-[#DDD0B4]"
                    >
                      {isEn ? 'CAPTAIN NAME' : 'KAPTAN ADI'}
                    </label>
                    <input
                      id="captain-name"
                      type="text"
                      maxLength={20}
                      disabled={isInLobbyOrConnecting}
                      value={identity.name}
                      onChange={(e) => onUpdateIdentity({ ...identity, name: e.target.value })}
                      placeholder={isEn ? 'Captain Jack' : 'Kaptan Ege'}
                      className="w-full h-10 px-3.5 rounded-sm bg-[#211B16] border border-[#7D663D] font-serif-body text-sm font-semibold text-[#F4ECDA] placeholder:text-[#7E725E] focus:outline-none focus:border-[#E5B85A] disabled:opacity-75"
                    />
                  </div>

                  {/* ARMA RENGİ (Textured Square Banner Swatches) */}
                  <div className="relative z-10 space-y-1.5">
                    <span className="block font-serif-body text-xs font-bold uppercase tracking-[0.1em] text-[#DDD0B4]">
                      {isEn ? 'CREST COLOR' : 'ARMA RENGİ'}
                    </span>
                    <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
                      {PLAYER_BANNER_OPTIONS.map((opt) => {
                        const active = identity.bannerColor === opt.color;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isInLobbyOrConnecting}
                            onClick={() =>
                              onUpdateIdentity({ ...identity, bannerColor: opt.color })
                            }
                            title={opt.name}
                            aria-label={opt.name}
                            aria-pressed={active}
                            className={`aspect-square rounded-sm p-0.5 cursor-pointer transition-transform active:scale-95 disabled:opacity-75 ${
                              active
                                ? 'border-2 border-[#EAB94A] shadow-[0_0_10px_rgba(234,185,74,0.45)] scale-105'
                                : 'border border-[#6D5A3B] hover:border-[#B69454]'
                            }`}
                            style={{ backgroundColor: '#1B1612' }}
                          >
                            <span
                              className="block w-full h-full rounded-[2px] border border-white/15 shadow-inner"
                              style={{ backgroundColor: opt.color }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Folder-Tab Card: ODA OLUŞTUR | ODAYA KATIL */}
                  <div className="relative z-10 flex-1 min-h-0 flex flex-col">
                    <div className="grid grid-cols-2 items-end gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setTab('HOST')}
                        className={`min-h-[40px] px-3 py-2 rounded-t-sm font-serif-body text-xs sm:text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                          tab === 'HOST'
                            ? 'bg-[#2C2824] text-[#F5ECD5] border-t border-x border-[#8E7343] relative z-10 -mb-px'
                            : 'bg-[#1D1A16] text-[#B0A289] hover:text-[#EFE4CC] border border-[#5C4B32] mb-0.5'
                        }`}
                      >
                        {isEn ? 'CREATE ROOM' : 'ODA OLUŞTUR'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('JOIN')}
                        className={`min-h-[40px] px-3 py-2 rounded-t-sm font-serif-body text-xs sm:text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                          tab === 'JOIN'
                            ? 'bg-[#2C2824] text-[#F5ECD5] border-t border-x border-[#8E7343] relative z-10 -mb-px'
                            : 'bg-[#1D1A16] text-[#B0A289] hover:text-[#EFE4CC] border border-[#5C4B32] mb-0.5'
                        }`}
                      >
                        {isEn ? 'JOIN ROOM' : 'ODAYA KATIL'}
                      </button>
                    </div>

                    <div className="flex-1 min-h-0 bg-[#2C2824] border border-[#8E7343] rounded-b-sm p-3.5 sm:p-4 flex flex-col gap-3 shadow-[inset_0_2px_10px_rgba(0,0,0,0.4)]">
                      {tab === 'JOIN' ? (
                        <div className="flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-2">
                            <label
                              htmlFor="join-room-code"
                              className="block font-serif-body text-xs font-bold uppercase tracking-[0.1em] text-[#DDD0B4]"
                            >
                              {isEn ? 'ENTER ROOM CODE' : 'ODA KODU GİR'}
                            </label>
                            <input
                              id="join-room-code"
                              type="text"
                              maxLength={8}
                              disabled={isInLobbyOrConnecting}
                              value={joinCode}
                              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                              placeholder="73A4"
                              className="w-full h-11 px-3.5 rounded-sm bg-[#1F1B17] border border-[#7D663D] font-mono-num text-lg font-extrabold tracking-[0.25em] uppercase text-[#F5D480] focus:outline-none focus:border-[#E5B85A] disabled:opacity-60"
                            />
                            <p className="text-[11px] text-[#BEB199] leading-relaxed pt-1">
                              {isEn
                                ? 'Join an existing P2P room with your balanced starter island.'
                                : 'Kurucunun paylaştığı kodu girerek eşit şartlı adanla odaya bağlan.'}
                            </p>
                          </div>

                          {!isInLobbyOrConnecting && (
                            <button
                              type="button"
                              disabled={!identity.name.trim() || joinCode.trim().length < 4}
                              onClick={() => onJoinRoom(joinCode.trim().toUpperCase())}
                              className="w-full min-h-[42px] px-4 rounded-sm btn-brass disabled:opacity-45 disabled:cursor-not-allowed font-serif-body text-xs sm:text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Users className="w-4 h-4" />
                              <span>{isEn ? 'Join Room' : 'Odaya Bağlan'}</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-serif-body text-xs font-bold uppercase tracking-wider text-[#DDD0B4]">
                              {isEn ? 'Saved Rooms' : 'Kayıtlı Odalar'} ({savedRooms.length})
                            </span>
                            <div>
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept="application/json"
                                onChange={(e) => void handleImportFile(e)}
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="min-h-[30px] px-2.5 rounded-sm bg-[#1E1A16] hover:bg-[#38322B] border border-[#7D663D] text-[11px] font-semibold text-[#EAE0CC] flex items-center gap-1 cursor-pointer"
                              >
                                <Upload className="w-3 h-3" />
                                <span>{isEn ? 'Import' : 'İçe Aktar'}</span>
                              </button>
                            </div>
                          </div>

                          {importNotice && (
                            <div className="text-[11px] text-[#EAB94A] shrink-0">{importNotice}</div>
                          )}

                          <div
                            className={`overflow-y-auto divide-y divide-[#5D4C34]/45 rounded-sm border border-[#5D4C34]/75 bg-[#201D19] ${
                              isMobilePortrait ? 'max-h-36 min-h-[72px]' : 'flex-1 min-h-[90px]'
                            }`}
                          >
                            {savedRooms.length === 0 ? (
                              <div className="h-full min-h-[72px] px-3 py-3 text-xs text-[#9C907B] flex items-center justify-center text-center">
                                {isEn ? 'No saved online rooms yet.' : 'Henüz kayıtlı oda yok.'}
                              </div>
                            ) : (
                              savedRooms.map((rm) => (
                                <div
                                  key={rm.roomInfo.roomId}
                                  className="px-3 py-2 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-[#F6EFE0] font-mono-num truncate">
                                      {rm.roomInfo.roomId} ·{' '}
                                      {rm.roomInfo.rule === 'COOP' ? 'CO-OP' : 'PVP'}
                                    </div>
                                    <div className="text-[10px] text-[#AEA089] font-mono-num truncate">
                                      {Object.keys(rm.playersById).length}{' '}
                                      {isEn ? 'Captains' : 'Kaptan'} · {rm.openedTreasureIds.length}{' '}
                                      {isEn ? 'Chests' : 'Hazine'}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {!isInLobbyOrConnecting && (
                                      <button
                                        type="button"
                                        onClick={() => onCreateRoom(selectedRule, rm.roomInfo.roomId)}
                                        className="min-h-[28px] px-2.5 rounded-sm btn-emerald text-[11px] font-bold cursor-pointer"
                                      >
                                        {isEn ? 'Resume' : 'Aç'}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleExportRoom(rm)}
                                      title={isEn ? 'Export Room' : 'İndir'}
                                      className="w-7 h-7 rounded-sm bg-[#2D2822] hover:bg-[#3B342C] border border-[#6E5C3E]/60 text-[#EAE0CC] flex items-center justify-center cursor-pointer"
                                    >
                                      <Download className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await deleteRoomLedger(rm.roomInfo.roomId);
                                        await refreshSavedRooms();
                                      }}
                                      title={isEn ? 'Delete Room' : 'Sil'}
                                      className="w-7 h-7 rounded-sm bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/35 text-rose-300 flex items-center justify-center cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>

                          {!isInLobbyOrConnecting && (
                            <p className="text-[11px] text-[#AEA089]">
                              {isEn
                                ? 'Choose PVP/Co-op mode on the right and launch your room.'
                                : 'Sağdan PVP/Co-op modunu seçip yeni odanı başlatabilirsin.'}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* RIGHT COLUMN: Dark Slate-Leather Panel with Riveted Plaque, Rule Toggle, Crew Roster & Pointed Brass Button */}
                <section
                  className={`${
                    isMobilePortrait ? '' : 'col-span-6 min-h-0 overflow-y-auto'
                  } tex-dark-leather p-4 sm:p-5 flex flex-col justify-between gap-4`}
                >
                  <div className="space-y-4">
                    {/* Riveted Metal Room Code Plaque */}
                    {rivetedRoomPlaque}

                    {isInLobbyOrConnecting && roomInfo && (
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => void copyText(roomInfo.roomId, 'CODE')}
                          className="h-8 px-3 rounded-sm bg-[#2D2924] hover:bg-[#3B362F] border border-[#7D663D] text-xs font-semibold text-[#F2E6CD] flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedKind === 'CODE' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-[#E5B85A]" />
                          )}
                          <span>
                            {copiedKind === 'CODE'
                              ? isEn
                                ? 'Copied'
                                : 'Kopyalandı'
                              : isEn
                              ? 'Copy Code'
                              : 'Kodu Kopyala'}
                          </span>
                        </button>

                        {inviteUrl && (
                          <button
                            type="button"
                            onClick={() => void copyText(inviteUrl, 'LINK')}
                            className="h-8 px-3 rounded-sm bg-[#2D2924] hover:bg-[#3B362F] border border-[#7D663D] text-xs font-semibold text-[#F2E6CD] flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedKind === 'LINK' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Link2 className="w-3.5 h-3.5 text-[#E5B85A]" />
                            )}
                            <span>
                              {copiedKind === 'LINK'
                                ? isEn
                                  ? 'Copied'
                                  : 'Alındı'
                                : isEn
                                ? 'Invite Link'
                                : 'Davet Linki'}
                            </span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* PVP / CO-OP MODU Row */}
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#5B4D38]/55">
                      <span className="font-serif-body text-xs sm:text-sm font-bold uppercase tracking-wider text-[#E6DAC0]">
                        {isEn ? 'PVP / CO-OP MODE' : 'PVP / CO-OP MODU'}
                      </span>

                      {isInLobbyOrConnecting && role !== 'HOST' ? (
                        <span className="px-3 py-1 rounded-sm bg-[#1B1916] border border-[#7D663D] font-serif-body text-xs font-bold text-[#F5ECD5] uppercase">
                          {activeRule}
                        </span>
                      ) : (
                        <div className="inline-flex rounded-sm bg-[#1A1814] border border-[#7D663D] p-0.5 gap-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (isInLobbyOrConnecting && role === 'HOST') {
                                onHostChangeRule('PVP');
                              } else {
                                setSelectedRule('PVP');
                              }
                            }}
                            className={`px-3 py-1 rounded-xs font-serif-body text-xs font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors ${
                              activeRule === 'PVP'
                                ? 'bg-[#3B3328] text-[#F5ECD5] border border-[#A68544]'
                                : 'text-[#A69982] hover:text-[#F5ECD5]'
                            }`}
                          >
                            <Swords className="w-3 h-3" />
                            <span>PVP</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isInLobbyOrConnecting && role === 'HOST') {
                                onHostChangeRule('COOP');
                              } else {
                                setSelectedRule('COOP');
                              }
                            }}
                            className={`px-3 py-1 rounded-xs font-serif-body text-xs font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors ${
                              activeRule === 'COOP'
                                ? 'bg-[#1D543B] text-[#F5ECD5] border border-[#61A882]'
                                : 'text-[#A69982] hover:text-[#F5ECD5]'
                            }`}
                          >
                            <Shield className="w-3 h-3" />
                            <span>CO-OP</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* MÜRETTEBAT LİSTESİ (4-Slot Framed Captain Table) */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-serif-body text-xs font-bold uppercase tracking-[0.1em] text-[#E6DAC0]">
                          {isEn ? 'CREW ROSTER' : 'MÜRETTEBAT LİSTESİ'}
                        </span>
                        {isInLobbyOrConnecting && (
                          <span className="text-[11px] font-mono-num text-[#B6A98F]">
                            {starterSlots.length} {isEn ? 'Islands' : 'Ada'}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        {isInLobbyOrConnecting ? (
                          <>
                            {players.map((p, idx) => (
                              <div
                                key={p.id}
                                className="px-3 py-2 rounded-sm bg-[#292520] border border-[#5D4F39] flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className="w-5 h-5 rounded-xs bg-[#1E1A16] border flex items-center justify-center shrink-0"
                                    style={{ borderColor: p.bannerColor }}
                                  >
                                    <User className="w-3.5 h-3.5 text-[#D8CEB8]" />
                                  </span>
                                  <span className="text-[#F4ECDA] font-medium truncate">
                                    [{idx + 1}] {p.name}
                                  </span>
                                </div>

                                <span className="flex items-center gap-1.5 shrink-0 font-semibold">
                                  {p.isHost ? (
                                    <>
                                      <span className="text-[#D8CEB8]">
                                        {isEn ? '(Host)' : '(Kurucu)'}
                                      </span>
                                      <Skull className="w-3.5 h-3.5 text-[#EAE0CC]" />
                                    </>
                                  ) : p.connected ? (
                                    <span className="text-emerald-400 flex items-center gap-1">
                                      <span>{isEn ? 'Ready' : 'Hazır'}</span>
                                      <Check className="w-3.5 h-3.5" />
                                    </span>
                                  ) : (
                                    <span className="text-[#8C8270]">
                                      {isEn ? 'Offline' : 'Çevrimdışı'}
                                    </span>
                                  )}
                                </span>
                              </div>
                            ))}

                            {Array.from({ length: emptyCount }).map((_, idx) => (
                              <button
                                key={`open-slot-${idx}`}
                                type="button"
                                onClick={() => {
                                  if (inviteUrl) {
                                    void copyText(inviteUrl, 'LINK');
                                  } else if (roomInfo?.roomId) {
                                    void copyText(roomInfo.roomId, 'CODE');
                                  }
                                }}
                                className="w-full px-3 py-2 rounded-sm bg-[#23201B] hover:bg-[#2B2721] border border-[#4D4230] flex items-center justify-between gap-2 text-xs text-[#9C907B] cursor-pointer transition-colors"
                              >
                                <span className="flex items-center gap-2.5">
                                  <span className="w-5 h-5 rounded-xs bg-[#1A1713] border border-[#4D4230] flex items-center justify-center shrink-0">
                                    <User className="w-3.5 h-3.5 text-[#7E7360]" />
                                  </span>
                                  <span>[{players.length + idx + 1}]</span>
                                </span>
                                <span className="text-[#AEA089]">
                                  [{isEn ? 'Invite' : 'Davet Et'}]
                                </span>
                              </button>
                            ))}
                          </>
                        ) : (
                          <>
                            <div className="px-3 py-2 rounded-sm bg-[#292520] border border-[#5D4F39] flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className="w-5 h-5 rounded-xs bg-[#1E1A16] border flex items-center justify-center shrink-0"
                                  style={{ borderColor: identity.bannerColor }}
                                >
                                  <User className="w-3.5 h-3.5 text-[#D8CEB8]" />
                                </span>
                                <span className="text-[#F4ECDA] font-medium truncate">
                                  [1] {identity.name.trim() || (isEn ? 'Captain' : 'Kaptan')}
                                </span>
                              </div>
                              <span className="flex items-center gap-1.5 text-[#D8CEB8] font-semibold">
                                <span>{tab === 'HOST' ? '(Host)' : isEn ? 'Ready' : 'Hazır'}</span>
                                {tab === 'HOST' && <Skull className="w-3.5 h-3.5" />}
                              </span>
                            </div>
                            {[2, 3, 4].map((slotNum) => (
                              <div
                                key={slotNum}
                                className="px-3 py-2 rounded-sm bg-[#23201B] border border-[#4D4230] flex items-center justify-between gap-2 text-xs text-[#8E8370]"
                              >
                                <span className="flex items-center gap-2.5">
                                  <span className="w-5 h-5 rounded-xs bg-[#1A1713] border border-[#4D4230] flex items-center justify-center shrink-0">
                                    <User className="w-3.5 h-3.5 text-[#6D6352]" />
                                  </span>
                                  <span>[{slotNum}]</span>
                                </span>
                                <span>[{isEn ? 'Empty Slot' : 'Boş Slot'}]</span>
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Pointed Brass Button Row */}
                  <div className="pt-1 flex items-center gap-2">
                    {isInLobbyOrConnecting ? (
                      <>
                        <button
                          type="button"
                          onClick={onDisconnect}
                          className="min-h-[48px] px-4 rounded-sm bg-[#2A251F] hover:bg-[#383229] border border-[#7D663D] text-xs font-bold uppercase tracking-wider text-[#E6DAC0] cursor-pointer whitespace-nowrap"
                        >
                          {isEn ? 'Leave' : 'Ayrıl'}
                        </button>
                        {role === 'HOST' ? (
                          brassNotchButton(
                            isEn ? 'START GAME' : 'OYUNU BAŞLAT',
                            onHostStartGame,
                            false,
                            <Play className="w-4 h-4 fill-current text-[#1D1508]" />
                          )
                        ) : (
                          <div className="flex-1 min-h-[48px] px-4 rounded-sm bg-[#26231F] border border-[#7D663D] text-xs font-semibold text-[#E6DAC0] flex items-center justify-center gap-2">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#E5B85A] shrink-0" />
                            <span className="truncate">
                              {isEn ? 'Waiting for host...' : 'Kurucu bekleniyor...'}
                            </span>
                          </div>
                        )}
                      </>
                    ) : tab === 'HOST' ? (
                      brassNotchButton(
                        isEn ? 'CREATE ROOM' : 'ODA OLUŞTUR',
                        () => onCreateRoom(selectedRule),
                        !identity.name.trim(),
                        <Globe className="w-4 h-4 text-[#1D1508]" />
                      )
                    ) : (
                      brassNotchButton(
                        isEn ? 'JOIN ROOM' : 'ODAYA KATIL',
                        () => onJoinRoom(joinCode.trim().toUpperCase()),
                        !identity.name.trim() || joinCode.trim().length < 4,
                        <Users className="w-4 h-4 text-[#1D1508]" />
                      )
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
