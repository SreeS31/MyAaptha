import {useState} from 'react';

type Member = {
  id: number;
  displayName: string;
  relation: string;
  accountStatus?: string;
  identityType?: string | null;
};

export function PendingTreeMembers({members, reveal}: {
  members: Member[];
  reveal: (id: number) => void;
}) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(10);
  const pending = new Map<number, Member>();
  for (const member of members) {
    if (member.accountStatus === 'INVITED' && member.identityType !== 'MANAGED') {
      pending.set(member.id, member);
    }
  }
  if (!pending.size) return null;
  const term = pending.size > 10 ? query.trim().toLowerCase() : '';
  const matches = Array.from(pending).filter(([, member]) => member.displayName.toLowerCase().includes(term) || member.relation.toLowerCase().includes(term));
  return <details className="pending-tree-members">
    <summary>Not joined yet ({pending.size})</summary>
    <p>A dashed border marks people who have not joined MyAaptha. Choose a name to find them in the tree.</p>
    {pending.size > 10 && <input type="search" aria-label="Find by name or relationship"
      value={query} onChange={event => {setQuery(event.target.value); setLimit(10);}}/>}
    <div>
      {matches.slice(0, limit).map(([id, member]) =>
        <button key={id} type="button" onClick={() => reveal(id)}>{member.displayName} <small>({member.relation})</small></button>)}
      {!matches.length && <span role="status">No matching names</span>}
      {matches.length > limit && <button type="button" onClick={() => setLimit(limit + 10)}>Show more names</button>}
    </div>
  </details>;
}
