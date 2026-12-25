import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowLeft, Check, Copy, LogOut, Play, RefreshCw, UserPlus, UserX, Volume2, Wifi } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { getRoomInfo, getServerUrl, wakeServer } from '../lib/api.js';
import { isNativePlatform } from '../lib/native.js';
import { copyText } from '../lib/clipboard.js';
import { PLAYER_COLORS } from '../lib/storage.js';
import { PackFilterControls } from './PackFilterControls.jsx';

export function OnlineLobbyScreen({
  initialCode = '',
  catalogs = {},
  onEnsurePack,
  roomState,
  viewerPlayerId,
  lastRoomSession = null,
  savedProfile = null,
  error,
  onBack,
  onCreateRoom,
  onJoinRoom,
  onRejoinLastRoom,
  onUpdateSettings,
  onStartMatch,
  onKickPlayer,
  onLeaveRoom,
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState(initialCode ? 'join' : 'create');
  const [name, setName] = useState(savedProfile?.name || '');
  const [code, setCode] = useState(initialCode);
  const [color, setColor] = useState(savedProfile?.color || PLAYER_COLORS[0]);
  const [roomInfo, setRoomInfo] = useState(null);
  const [serverStatus, setServerStatus] = useState('checking');
  const [songCount, setSongCount] = useState(0);
  const [lanUrl, setLanUrl] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialCode && initialCode.length === 4) {
      setCode(initialCode);
      setTab('join');
    }
  }, [initialCode]);

  useEffect(() => {
    if (roomState || tab !== 'join' || code.trim().length !== 4) {
      setRoomInfo(null);
      return undefined;
    }
    let active = true;
    getRoomInfo(code.trim())
      .then((info) => {
        if (active) setRoomInfo(info);
      })
      .catch(() => {
        if (active) setRoomInfo(null);
      });
    return () => {
      active = false;
    };
  }, [roomState, tab, code]);

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    const wakeTimer = setTimeout(() => {
      if (active) setServerStatus((prev) => (prev === 'checking' ? 'waking' : prev));
    }, 3000);

    wakeServer({ maxWaitMs: 90000, signal: ctrl.signal })
      .then((res) => {
        if (!active) return;
        setSongCount(res.songs || 0);
        if (res.lanUrl) setLanUrl(res.lanUrl);
        setServerStatus('ready');
      })
      .catch(() => {
        if (!active) return;
        setServerStatus('offline');
      });

    return () => {
      active = false;
      ctrl.abort();
      clearTimeout(wakeTimer);
    };
  }, []);

  const inviteBaseUrl = (() => {
    if (typeof window === 'undefined') return '';
    if (isNativePlatform()) return getServerUrl();
    const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    if (isLocalHost && lanUrl) return lanUrl;
    if (/^https?:/.test(window.location.protocol)) return window.location.origin;
    return getServerUrl();
  })();

  const inviteUrl = roomState?.code ? `${inviteBaseUrl}/?room=${roomState.code}` : '';

  useEffect(() => {
    if (!inviteUrl) {
      setQrUrl('');
      return;
    }
    QRCode.toDataURL(inviteUrl, { width: 170, margin: 1 })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [inviteUrl]);

  const copyInvite = () => {
    if (!inviteUrl) return;
    copyText(inviteUrl).then((ok) => {
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    });
  };

  if (roomState) {
    const isHost = roomState.hostId === viewerPlayerId;
    const settings = roomState.settings;
    const canStart = roomState.lobbyPlayers.length >= 2;

    return (
      <div className="panel">
        <div className="panel-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button type="button" className="icon-pill" style={{ whiteSpace: 'nowrap' }} onClick={onLeaveRoom}>
              <LogOut size={15} />
              <span>{t('leaveRoom')}</span>
            </button>
            <h2>{t('onlineTitle')}</h2>
          </div>
        </div>

        {error && <div className="error-toast">{error}</div>}

        <div className="lobby-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="room-code-box">
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                {t('lobbyRoomCode')}
              </span>
              <div className="room-code-big">{roomState.code}</div>
              {qrUrl && (
                <div className="qr-frame">
                  <img src={qrUrl} alt={roomState.code} width={150} height={150} />
                </div>
              )}
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t('scanToJoin')}</span>
              {inviteUrl && (
                <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--sky)', wordBreak: 'break-all' }}>
                  {inviteUrl}
                </span>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={copyInvite}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                <span>{copied ? t('copied') : t('copyInvite')}</span>
              </button>
            </div>

            <div className="pack-card" style={{ padding: 14 }}>
              <strong style={{ marginBottom: 6 }}>
                {t('lobbyPlayersTitle', { count: roomState.lobbyPlayers.length })}
              </strong>
              {roomState.lobbyPlayers.map((p) => (
                <div key={p.id} className="lobby-player-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span className="score-dot" style={{ background: p.color }} />
                    <span style={{ fontWeight: 600 }}>{p.name}</span>
                    {p.isHost && (
                      <span className="pack-badge ready" style={{ fontSize: '0.68rem' }}>
                        {t('hostBadge')}
                      </span>
                    )}
                    {p.id === viewerPlayerId && (
                      <span className="pack-badge soon" style={{ fontSize: '0.68rem' }}>
                        {t('youBadge')}
                      </span>
                    )}
                    {p.connected === false && (
                      <span
                        className="pack-badge"
                        style={{
                          fontSize: '0.66rem',
                          background: 'rgba(245, 158, 11, 0.18)',
                          color: '#fbbf24',
                          border: '1px solid rgba(245, 158, 11, 0.35)',
                        }}
                      >
                        {t('offlineBadge')}
                      </span>
                    )}
                  </div>
                  {isHost && !p.isHost && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onKickPlayer(p.id)}
                      title="Kick"
                    >
                      <UserX size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field-group" style={{ marginBottom: 0 }}>
              <label className="field-label">{t('rulesetLabel')}</label>
              <div className="segmented-grid">
                {['classic', 'simple'].map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={!isHost}
                    className={`seg-option ${settings.ruleset === r ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ ruleset: r })}
                  >
                    <div className="seg-title">{t(r === 'classic' ? 'rulesetClassic' : 'rulesetSimple')}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group" style={{ marginBottom: 0 }}>
              <label className="field-label">{t('targetCardsLabel')}</label>
              <div className="segmented-grid">
                {[7, 10, 12].map((count) => (
                  <button
                    key={count}
                    type="button"
                    disabled={!isHost}
                    className={`seg-option ${settings.targetCards === count ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ targetCards: count })}
                  >
                    <div className="seg-title mono">{count}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group" style={{ marginBottom: 0 }}>
              <label className="field-label">{t('audioModeLabel')}</label>
              <div className="segmented-grid">
                <button
                  type="button"
                  disabled={!isHost}
                  className={`seg-option ${settings.audioMode === 'host-only' ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ audioMode: 'host-only' })}
                >
                  <div className="seg-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Volume2 size={14} /> {t('audioHostOnly')}
                  </div>
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  className={`seg-option ${settings.audioMode === 'all-devices' ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ audioMode: 'all-devices' })}
                >
                  <div className="seg-title">{t('audioAllDevices')}</div>
                </button>
              </div>
            </div>

            {settings.ruleset === 'classic' && (
              <div className="field-group" style={{ marginBottom: 0 }}>
                <label className="field-label">{t('challengeTimerLabel')}</label>
                <div className="segmented-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(104px, 1fr))' }}>
                  {[
                    [15, t('timer15')],
                    [20, t('timer20')],
                    [25, t('timer25')],
                    [0, t('timerOff')],
                  ].map(([sec, label]) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={!isHost}
                      className={`seg-option ${settings.challengeSeconds === sec ? 'active' : ''}`}
                      onClick={() => onUpdateSettings({ challengeSeconds: sec })}
                    >
                      <div className="seg-title">{label}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <PackFilterControls
              catalogs={catalogs}
              packId={settings.packId || 'world-hits'}
              genre={settings.genre || 'all'}
              era={settings.era || 'all'}
              disabled={!isHost}
              compact
              onEnsurePack={onEnsurePack}
              onChangePack={(nextPack, next) =>
                onUpdateSettings({ packId: nextPack, genre: next.genre, era: next.era })
              }
              onChangeGenre={(nextGenre, next) =>
                onUpdateSettings({ genre: nextGenre, era: next.era })
              }
              onChangeEra={(nextEra) => onUpdateSettings({ era: nextEra })}
            />

            {isHost ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!canStart}
                onClick={onStartMatch}
              >
                <Play size={17} />
                <span>{canStart ? t('startMatch') : t('needTwoOnline')}</span>
              </button>
            ) : (
              <div className="pack-card" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                {t('waitingForHost')}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="panel" style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="panel-header">
        <button type="button" className="icon-pill" onClick={onBack}>
          <ArrowLeft size={16} />
          <span>{t('back')}</span>
        </button>
        <h2>{t('onlineTitle')}</h2>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 12px',
          borderRadius: 10,
          background: 'var(--bg-surface)',
          marginBottom: 16,
          fontSize: '0.84rem',
          color:
            serverStatus === 'ready'
              ? '#34d399'
              : serverStatus === 'offline'
              ? '#fda4af'
              : 'var(--gold)',
        }}
      >
        <Wifi size={15} />
        <span>
          {serverStatus === 'ready'
            ? t('serverStatusReady', { songs: songCount })
            : serverStatus === 'waking'
            ? t('serverStatusWaking')
            : serverStatus === 'offline'
            ? t('serverStatusOffline')
            : t('serverStatusChecking')}
        </span>
      </div>

      {error && <div className="error-toast">{error}</div>}

      {lastRoomSession?.code && onRejoinLastRoom && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            padding: '12px 14px',
            borderRadius: 14,
            background: 'rgba(245, 158, 11, 0.12)',
            border: '1px solid rgba(245, 158, 11, 0.38)',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <strong style={{ fontSize: '0.92rem', color: 'var(--gold)' }}>
              {t('rejoinBannerTitle', { code: lastRoomSession.code })}
            </strong>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              {t('rejoinBannerSub', { name: lastRoomSession.name || 'Player' })}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={serverStatus === 'offline'}
            onClick={onRejoinLastRoom}
          >
            <RefreshCw size={14} />
            <span>{t('rejoinBannerBtn')}</span>
          </button>
        </div>
      )}

      <div className="segmented-grid" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={`seg-option ${tab === 'create' ? 'active' : ''}`}
          onClick={() => setTab('create')}
        >
          <div className="seg-title">{t('createRoomTab')}</div>
        </button>
        <button
          type="button"
          className={`seg-option ${tab === 'join' ? 'active' : ''}`}
          onClick={() => setTab('join')}
        >
          <div className="seg-title">{t('joinRoomTab')}</div>
        </button>
      </div>

      <div className="field-group">
        <label className="field-label">{t('yourName')}</label>
        <input
          type="text"
          className="text-input"
          maxLength={20}
          value={name}
          placeholder="DJ Alex"
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="field-group">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {PLAYER_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className="color-dot"
              style={{
                background: c,
                outline: color === c ? '3px solid #fff' : 'none',
                outlineOffset: 2,
              }}
              aria-label={c}
            />
          ))}
        </div>
      </div>

      {tab === 'join' && (
        <>
          <div className="field-group">
            <label className="field-label">{t('roomCodeLabel')}</label>
            <input
              type="text"
              className="text-input mono"
              maxLength={4}
              value={code}
              placeholder="ABCD"
              style={{ textTransform: 'uppercase', letterSpacing: '0.2em', fontSize: '1.2rem' }}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
          </div>

          {roomInfo?.status === 'playing' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 14,
                background: 'var(--bg-surface)',
                border: '1px solid rgba(56, 189, 248, 0.32)',
                marginBottom: 14,
              }}
            >
              {roomInfo.disconnectedPlayers?.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--gold)', marginBottom: 8 }}>
                    {t('rejoinSeatPrompt')}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {roomInfo.disconnectedPlayers.map((dp) => (
                      <button
                        key={dp.name}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          onJoinRoom({
                            code: code.trim(),
                            name: dp.name,
                            avatar: 'vinyl',
                            color: dp.color || color,
                          })
                        }
                      >
                        <span className="score-dot" style={{ background: dp.color || color }} />
                        <RefreshCw size={13} />
                        <span>{t('rejoinSeatPill', { name: dp.name, count: dp.cards })}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', color: 'var(--sky)' }}>
                <UserPlus size={15} style={{ flexShrink: 0 }} />
                <span>{t('lateJoinNotice', { count: roomInfo.minCards || 1 })}</span>
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'create' ? (
        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%' }}
          disabled={serverStatus === 'offline'}
          onClick={() => onCreateRoom({ name: name.trim() || 'Host', avatar: 'vinyl', color })}
        >
          {t('createRoomBtn')}
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%' }}
          disabled={serverStatus === 'offline' || code.trim().length < 4}
          onClick={() =>
            onJoinRoom({ code: code.trim(), name: name.trim() || 'Player', avatar: 'vinyl', color })
          }
        >
          {roomInfo?.status === 'playing' ? t('joinOngoingBtn') : t('joinRoomBtn')}
        </button>
      )}
    </div>
  );
}
