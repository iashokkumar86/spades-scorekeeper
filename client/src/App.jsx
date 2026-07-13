import { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { AVATARS, randomAvatar } from './avatars.js';
import { THEME_NAMES, CUSTOM_THEME, suggestNames } from './themes.js';

const socket = io({ autoConnect: true });

async function api(path, options) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function AvatarPicker({ value, onChange }) {
  return (
    <div className="avatar-grid">
      {AVATARS.map((url) => (
        <img
          key={url}
          src={url}
          alt="avatar"
          className={value === url ? 'selected' : ''}
          onClick={() => onChange(url)}
        />
      ))}
    </div>
  );
}

function Home({ onGame, setError }) {
  const [teams, setTeams] = useState([
    { name: '', avatar: AVATARS[0] },
    { name: '', avatar: AVATARS[1] },
  ]);
  const [decks, setDecks] = useState(1);
  const [theme, setTheme] = useState(THEME_NAMES[0]);
  const [customTheme, setCustomTheme] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [pickerIdx, setPickerIdx] = useState(null);
  const [busy, setBusy] = useState(false);

  const updateTeam = (i, patch) =>
    setTeams((ts) => ts.map((t, j) => (j === i ? { ...t, ...patch } : t)));

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const game = await api('/api/games', {
        method: 'POST',
        body: JSON.stringify({ teams, numberOfDecks: Number(decks) }),
      });
      onGame(game);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    setBusy(true);
    setError('');
    try {
      const game = await api(`/api/games/${joinCode.trim().toUpperCase()}`);
      onGame(game);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card">
        <h2 style={{ marginBottom: 12 }}>New Game</h2>
        <label>Team name theme</label>
        <div className="row" style={{ marginBottom: 12 }}>
          <select value={theme} onChange={(e) => setTheme(e.target.value)} style={{ marginBottom: 0 }}>
            {THEME_NAMES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
            <option value={CUSTOM_THEME}>{CUSTOM_THEME}</option>
          </select>
          <button
            className="secondary small"
            style={{ flex: 'none' }}
            disabled={theme === CUSTOM_THEME && !customTheme.trim()}
            onClick={() => {
              const activeTheme = theme === CUSTOM_THEME ? customTheme : theme;
              const names = suggestNames(activeTheme, teams.length);
              setTeams((ts) => ts.map((t, i) => ({ ...t, name: names[i] })));
            }}
          >
            🎲 Suggest names
          </button>
        </div>
        {theme === CUSTOM_THEME && (
          <input
            placeholder="Type your own theme (e.g. Pirates, Office, Dinosaurs)"
            value={customTheme}
            onChange={(e) => setCustomTheme(e.target.value)}
          />
        )}
        {teams.map((t, i) => (
          <div key={i}>
            <div className="team-row">
              <img
                className="avatar-md"
                src={t.avatar}
                alt=""
                style={{ cursor: 'pointer' }}
                onClick={() => setPickerIdx(pickerIdx === i ? null : i)}
              />
              <input
                placeholder={`Team ${i + 1} name`}
                value={t.name}
                onChange={(e) => updateTeam(i, { name: e.target.value })}
              />
              {teams.length > 2 && (
                <button
                  className="danger"
                  onClick={() => setTeams((ts) => ts.filter((_, j) => j !== i))}
                >
                  ✕
                </button>
              )}
            </div>
            {pickerIdx === i && (
              <AvatarPicker
                value={t.avatar}
                onChange={(avatar) => {
                  updateTeam(i, { avatar });
                  setPickerIdx(null);
                }}
              />
            )}
          </div>
        ))}
        <button
          className="secondary small"
          style={{ marginBottom: 14 }}
          onClick={() => setTeams((ts) => [...ts, { name: '', avatar: randomAvatar() }])}
        >
          + Add team
        </button>
        <label>Number of decks (2 players per team)</label>
        <select value={decks} onChange={(e) => setDecks(e.target.value)}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n} deck{n > 1 ? 's' : ''} — {Math.floor((52 * n) / (2 * teams.length))} rounds
            </option>
          ))}
        </select>
        <button onClick={create} disabled={busy || teams.some((t) => !t.name.trim())}>
          Start Game
        </button>
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Join Game</h2>
        <input
          placeholder="Room code (e.g. AB3X)"
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          maxLength={4}
        />
        <button className="secondary" onClick={join} disabled={busy || joinCode.trim().length !== 4}>
          Join
        </button>
      </div>
    </>
  );
}

function Standings({ game }) {
  return (
    <div className="card">
      <h3 style={{ marginBottom: 8 }}>Standings</h3>
      {game.standings.map((s) => (
        <div className="standings-item" key={s.teamId}>
          <span className="rank">#{s.rank}</span>
          {s.avatar && <img className="avatar-sm" src={s.avatar} alt="" />}
          <span className="name">{s.name}</span>
          <span>
            <span className="score">{s.score}</span>
            <div className="bags">{s.bags} bag{s.bags === 1 ? '' : 's'}</div>
          </span>
        </div>
      ))}
    </div>
  );
}

function RoundEntry({ game, setError, onSubmitted }) {
  const empty = useMemo(
    () => Object.fromEntries(game.teams.map((t) => [t.id, { bid: '', tricks: '' }])),
    [game.teams, game.currentRound]
  );
  const [entries, setEntries] = useState(empty);
  const [busy, setBusy] = useState(false);

  useEffect(() => setEntries(empty), [empty]);

  const set = (teamId, field, value) => {
    let v = value;
    if (v !== '') {
      const n = Math.floor(Number(v));
      if (Number.isNaN(n)) return;
      v = String(Math.min(Math.max(n, 0), game.currentRound));
    }
    setEntries((e) => ({ ...e, [teamId]: { ...e[teamId], [field]: v } }));
  };

  const bidTotal = game.teams.reduce((a, t) => a + (Number(entries[t.id]?.bid) || 0), 0);
  const trickTotal = game.teams.reduce((a, t) => a + (Number(entries[t.id]?.tricks) || 0), 0);
  const bidsFilled = game.teams.every((t) => entries[t.id]?.bid !== '');
  const tricksFilled = game.teams.every((t) => entries[t.id]?.tricks !== '');
  const allFilled = bidsFilled && tricksFilled;
  const bidsInvalid = bidsFilled && bidTotal === game.currentRound;
  const tricksInvalid = tricksFilled && trickTotal !== game.currentRound;

  const startIdx = (game.currentRound - 1) % game.teams.length;
  const orderedTeams = [
    ...game.teams.slice(startIdx),
    ...game.teams.slice(0, startIdx),
  ];

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`/api/games/${game.roomId}/rounds`, {
        method: 'POST',
        body: JSON.stringify({
          entries: game.teams.map((t) => ({
            teamId: t.id,
            bid: Number(entries[t.id].bid),
            tricks: Number(entries[t.id].tricks),
          })),
        }),
      });
      onSubmitted();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <h3 style={{ marginBottom: 4 }}>
        Round {game.currentRound} <span className="muted">of {game.totalRounds}</span>
      </h3>
      <p className="muted" style={{ marginBottom: 12 }}>
        Total bids must NOT equal {game.currentRound}. Total tricks must equal {game.currentRound}.
      </p>
      <div className="leader-banner" style={{ background: 'var(--card-2)', color: 'var(--accent)' }}>
        🃏 {orderedTeams[0].name} starts round {game.currentRound}
      </div>
      <div className="round-entry-grid">
        <span className="head">Team</span>
        <span className="head">Bid</span>
        <span className="head">Tricks won</span>
        {orderedTeams.map((t) => (
          <FragmentRow key={t.id} team={t} entry={entries[t.id]} set={set} max={game.currentRound} />
        ))}
      </div>
      {bidsInvalid && (
        <div className="error">
          Total bids = {bidTotal}, which equals the round number. Someone must re-bid.
        </div>
      )}
      {tricksInvalid && (
        <div className="error">
          Total tricks = {trickTotal}, but must equal {game.currentRound}.
        </div>
      )}
      <button onClick={submit} disabled={busy || !allFilled || bidsInvalid || tricksInvalid}>
        Score Round {game.currentRound}
      </button>
    </div>
  );
}

function FragmentRow({ team, entry, set, max }) {
  return (
    <>
      <span className="team-cell">
        {team.avatar && <img className="avatar-sm" src={team.avatar} alt="" />}
        {team.name}
      </span>
      <input
        type="number"
        min="0"
        max={max}
        value={entry?.bid ?? ''}
        onChange={(e) => set(team.id, 'bid', e.target.value)}
      />
      <input
        type="number"
        min="0"
        max={max}
        value={entry?.tricks ?? ''}
        onChange={(e) => set(team.id, 'tricks', e.target.value)}
      />
    </>
  );
}

function EditRound({ game, round, setError, onSaved, onCancel }) {
  const [edits, setEdits] = useState(() =>
    Object.fromEntries(
      round.entries.map((e) => [e.teamId, { bid: String(e.bid), tricks: String(e.tricks) }])
    )
  );
  const [busy, setBusy] = useState(false);

  const set = (teamId, field, value) => {
    let v = value;
    if (v !== '') {
      const n = Math.floor(Number(v));
      if (Number.isNaN(n)) return;
      v = String(Math.min(Math.max(n, 0), round.roundNumber));
    }
    setEdits((e) => ({ ...e, [teamId]: { ...e[teamId], [field]: v } }));
  };

  const bidTotal = game.teams.reduce((a, t) => a + (Number(edits[t.id]?.bid) || 0), 0);
  const trickTotal = game.teams.reduce((a, t) => a + (Number(edits[t.id]?.tricks) || 0), 0);
  const allFilled = game.teams.every(
    (t) => edits[t.id]?.bid !== '' && edits[t.id]?.tricks !== ''
  );
  const bidsInvalid = bidTotal === round.roundNumber;
  const tricksInvalid = trickTotal !== round.roundNumber;

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`/api/games/${game.roomId}/rounds/${round.roundNumber}`, {
        method: 'PUT',
        body: JSON.stringify({
          entries: game.teams.map((t) => ({
            teamId: t.id,
            bid: Number(edits[t.id].bid),
            tricks: Number(edits[t.id].tricks),
          })),
        }),
      });
      onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ border: '1px solid var(--accent)' }}>
      <h3 style={{ marginBottom: 4 }}>Edit Round {round.roundNumber}</h3>
      <p className="muted" style={{ marginBottom: 12 }}>
        All scores and bags will be recalculated from round 1.
      </p>
      <div className="round-entry-grid">
        <span className="head">Team</span>
        <span className="head">Bid</span>
        <span className="head">Tricks won</span>
        {game.teams.map((t) => (
          <FragmentRow
            key={t.id}
            team={t}
            entry={edits[t.id]}
            set={set}
            max={round.roundNumber}
          />
        ))}
      </div>
      {bidsInvalid && (
        <div className="error">
          Total bids = {bidTotal}, which equals the round number. Someone must re-bid.
        </div>
      )}
      {tricksInvalid && (
        <div className="error">
          Total tricks = {trickTotal}, but must equal {round.roundNumber}.
        </div>
      )}
      <div className="row">
        <button onClick={save} disabled={busy || !allFilled || bidsInvalid || tricksInvalid}>
          Save changes
        </button>
        <button className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function History({ game, setError, onChanged }) {
  const [editingRound, setEditingRound] = useState(null);
  if (game.rounds.length === 0) return null;
  const editing = game.rounds.find((r) => r.roundNumber === editingRound);
  return (
    <>
      {editing && (
        <EditRound
          game={game}
          round={editing}
          setError={setError}
          onSaved={() => {
            setEditingRound(null);
            onChanged();
          }}
          onCancel={() => setEditingRound(null)}
        />
      )}
      <div className="card">
        <h3 style={{ marginBottom: 8 }}>Round History</h3>
        <div style={{ overflowX: 'auto' }}>
          <table className="history">
            <thead>
              <tr>
                <th>Rd</th>
                {game.teams.map((t) => (
                  <th key={t.id}>{t.name}</th>
                ))}
                <th></th>
              </tr>
            </thead>
            <tbody>
              {game.rounds.map((r) => (
                <tr key={r.id}>
                  <td>{r.roundNumber}</td>
                  {game.teams.map((t) => {
                    const e = r.entries.find((x) => x.teamId === t.id);
                    if (!e) return <td key={t.id}>—</td>;
                    return (
                      <td key={t.id}>
                        {e.bid}/{e.tricks}{' '}
                        <span className={e.points >= 0 ? 'pts-pos' : 'pts-neg'}>
                          ({e.points >= 0 ? '+' : ''}
                          {e.points})
                        </span>
                      </td>
                    );
                  })}
                  <td>
                    <button
                      className="secondary small"
                      onClick={() => setEditingRound(r.roundNumber)}
                    >
                      ✏️
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted mt">Format: bid/tricks (points). Tap ✏️ to fix a past round.</p>
      </div>
    </>
  );
}

function GameView({ game, setGame, setError, onLeave }) {
  useEffect(() => {
    socket.emit('join', game.roomId);
    const handler = (state) => setGame(state);
    socket.on('gameState', handler);
    return () => socket.off('gameState', handler);
  }, [game.roomId, setGame]);

  const refresh = async () => {
    try {
      setGame(await api(`/api/games/${game.roomId}`));
    } catch (e) {
      setError(e.message);
    }
  };

  const finished = game.status === 'finished';
  const winner = finished ? game.standings[0] : null;
  const tie =
    finished && game.standings.length > 1 && game.standings[0].score === game.standings[1].score;

  return (
    <>
      <div className="card center">
        <p className="muted">Share this code with friends to watch live</p>
        <div className="room-code">{game.roomId}</div>
        <span className="badge">{game.numberOfDecks} deck{game.numberOfDecks > 1 ? 's' : ''}</span>
        <span className="badge">{game.totalRounds} rounds</span>
        <span className="badge">{game.teams.length} teams</span>
      </div>

      {finished ? (
        <div className="card winner">
          <div className="trophy">🏆</div>
          {tie ? (
            <h2>It's a tie!</h2>
          ) : (
            <>
              {winner.avatar && <img className="avatar-md" src={winner.avatar} alt="" />}
              <h2>{winner.name} wins!</h2>
              <p className="muted">Final score: {winner.score}</p>
            </>
          )}
        </div>
      ) : (
        <>
          {game.leader && game.rounds.length > 0 && (
            <div className="leader-banner">
              👑 {game.leader.name} is leading with {game.leader.score} points
            </div>
          )}
          {!game.leader && game.rounds.length > 0 && (
            <div className="leader-banner">🤝 It's currently a tie!</div>
          )}
          <RoundEntry game={game} setError={setError} onSubmitted={refresh} />
        </>
      )}

      <Standings game={game} />
      <History game={game} setError={setError} onChanged={refresh} />
      <button className="secondary" onClick={onLeave}>
        Leave game
      </button>
    </>
  );
}

export default function App() {
  const [game, setGame] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem('spades_room');
    if (saved) {
      api(`/api/games/${saved}`)
        .then(setGame)
        .catch(() => localStorage.removeItem('spades_room'));
    }
  }, []);

  useEffect(() => {
    if (game) localStorage.setItem('spades_room', game.roomId);
  }, [game]);

  return (
    <div className="container">
      <h1>♠️ Spades Scorekeeper</h1>
      <p className="subtitle">Track bids, tricks, bags and scores with friends — live.</p>
      {error && <div className="error">{error}</div>}
      {game ? (
        <GameView
          game={game}
          setGame={setGame}
          setError={setError}
          onLeave={() => {
            localStorage.removeItem('spades_room');
            setGame(null);
            setError('');
          }}
        />
      ) : (
        <Home onGame={setGame} setError={setError} />
      )}
    </div>
  );
}
