import React, { useEffect, useRef } from 'react';
import { GameEventLogItem } from '@trombon/shared';

interface EventLogProps {
  events: GameEventLogItem[];
}

export const EventLog: React.FC<EventLogProps> = ({ events }) => {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [events.length]);

  return (
    <aside className="event-log" aria-label="Game event log">
      <div className="event-log-header">Action Log</div>
      <div className="event-log-body">
        {events.length === 0 ? (
          <div className="event-empty">Waiting for first move...</div>
        ) : (
          events.map((ev) => (
            <div key={ev.id} className={`event-item event-${ev.type}`}>
              {ev.message}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
    </aside>
  );
};
