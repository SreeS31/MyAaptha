import type {FamilyPerson, FamilyTopology} from './family-layout';
type Hop = {id: number; step: string};
/** Display-only kinship. A unique father and mother share spouse labels in the diagram. */
export function familyPerspective(topology: FamilyTopology, people: FamilyPerson[], reference: number) {
  const gender = new Map<number, string>(), links = new Map<number, Hop[]>();
  for (const person of people) {
    let value = (person.gender || '').toLowerCase();
    if (!value || value === 'unspecified') {
      const role = (person.relationship?.type || '').toLowerCase();
      value = ['father', 'brother', 'husband', 'son', 'grandfather'].includes(role) ? 'male'
        : ['mother', 'sister', 'wife', 'daughter', 'grandmother'].includes(role) ? 'female' : '';
    }
    gender.set(person.id, value);
  }
  const link = (a: number, b: number, step: string) => {
    if (a !== b && topology.known.has(a) && topology.known.has(b)) {
      const list = links.get(a) || []; list.push({id: b, step}); links.set(a, list);
    }
  };
  for (const [child, parents] of topology.parents) for (const parent of parents) { link(child, parent, 'U'); link(parent, child, 'D'); }
  for (const edge of topology.ancestry) { link(edge.target, edge.source, 'UU'); link(edge.source, edge.target, 'DD'); }
  for (const key of topology.spousePairs) { const [a, b] = key.split(':').map(Number); link(a, b, 'S'); link(b, a, 'S'); }
  for (const pair of topology.siblings) { link(pair.anchor, pair.person, 'B'); link(pair.person, pair.anchor, 'B'); }
  const choose = (id: number, male: string, female: string, neutral: string) => gender.get(id) === 'male' ? male : gender.get(id) === 'female' ? female : neutral;
  const great = (count: number, word: string) => count === 0 ? word : count > 3 ? `${count}× great-${word.toLowerCase()}` : `Great-${'great-'.repeat(count - 1)}${word.toLowerCase()}`;
  const ancestor = (id: number, count: number) => count === 1 ? choose(id, 'Father', 'Mother', 'Parent') : great(count - 2, choose(id, 'Grandfather', 'Grandmother', 'Grandparent'));
  const descendant = (id: number, count: number) => count === 1 ? choose(id, 'Son', 'Daughter', 'Child') : great(count - 2, choose(id, 'Grandson', 'Granddaughter', 'Grandchild'));
  const ordinal = (n: number) => (new Map([[2, 'Second'], [3, 'Third'], [4, 'Fourth'], [5, 'Fifth']]).get(n) || `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'}`);
  const blood = (id: number, path: string): string | undefined => {
    if (!path || !/^U*B?D*$/.test(path)) return undefined;
    const across = path.includes('B') ? 1 : 0, up = (path.match(/U/g) || []).length + across, down = (path.match(/D/g) || []).length + across;
    if (!down) return ancestor(id, up);
    if (!up) return descendant(id, down);
    if (up === 1 && down === 1) return choose(id, 'Brother', 'Sister', 'Sibling');
    if (down === 1) return great(up - 2, choose(id, 'Uncle', 'Aunt', 'Parent’s sibling'));
    if (up === 1) return great(down - 2, choose(id, 'Nephew', 'Niece', 'Sibling’s child'));
    const degree = Math.min(up, down) - 1, removed = Math.abs(up - down);
    return (degree === 1 ? 'Cousin' : `${ordinal(degree)} cousin`) + (!removed ? '' : removed === 1 ? ' once removed' : removed === 2 ? ' twice removed' : ` ${removed} times removed`);
  };
  const named = (id: number, path: string): string | undefined => {
    const relative = blood(id, path); if (relative) return relative;
    if (path === 'S') return choose(id, 'Husband', 'Wife', 'Spouse');
    if (path === 'DU') return 'Co-parent';
    if (/^SU+$/.test(path)) return `${ancestor(id, path.length - 1)}-in-law`;
    if (/^D+S$/.test(path)) return `${descendant(id, path.length - 1)}-in-law`;
    if (['BS', 'SB', 'UDS', 'SUD'].includes(path)) return choose(id, 'Brother-in-law', 'Sister-in-law', 'Sibling-in-law');
    if (/^SD+$/.test(path)) return `Spouse’s ${descendant(id, path.length - 1).toLowerCase()}`;
    if (path.startsWith('S')) { const kin = blood(id, path.slice(1)); if (kin) return `${kin} (by marriage)`; }
    if (['UBS', 'UUDS'].includes(path)) return choose(id, 'Uncle (by marriage)', 'Aunt (by marriage)', 'Parent’s sibling’s spouse');
    return undefined;
  };
  // Uncommon connections retain their exact recorded path, never a guessed
  // blood relationship, marriage, or generic family category.
  const describe = (hops: Hop[]): string => {
    const id = hops[hops.length - 1].id, path = hops.map(hop => hop.step).join(''), exact = named(id, path);
    if (exact) return exact;
    for (let end = hops.length - 1; end > 0; end--) {
      const first = named(hops[end - 1].id, hops.slice(0, end).map(hop => hop.step).join(''));
      if (first) return `${first}’s ${describe(hops.slice(end)).toLowerCase()}`;
    }
    return 'Relationship not linked';
  };
  const labels = new Map<number, string>(), bloodSeen = new Set([`${reference}:up`]), relatives = [{id: reference, path: ''}];
  // Blood paths go up to a common ancestor, then down. A child's other parent
  // is a co-parent, not proof of a blood relationship.
  for (let i = 0; i < relatives.length; i++) for (const next of links.get(relatives[i].id) || []) {
    const path = relatives[i].path + next.step;
    if (next.id === reference || !/^U*B?D*$/.test(path)) continue;
    const phase = path.includes('D') ? 'down' : path.includes('B') ? 'across' : 'up', key = `${next.id}:${phase}`;
    if (bloodSeen.has(key)) continue;
    bloodSeen.add(key); relatives.push({id: next.id, path});
    if (!labels.has(next.id)) labels.set(next.id, blood(next.id, path)!);
  }
  const seen = new Set([reference]), queue: {id: number; hops: Hop[]}[] = [{id: reference, hops: []}];
  for (let i = 0; i < queue.length; i++) for (const next of links.get(queue[i].id) || []) if (!seen.has(next.id)) {
    seen.add(next.id); const hops = [...queue[i].hops, next]; queue.push({id: next.id, hops});
    if (!labels.has(next.id)) labels.set(next.id, describe(hops));
  }
  for (const partner of topology.partners.get(reference) || []) {
    const spouse = topology.spousePairs.has([reference, partner].sort((a, b) => a - b).join(':'));
    if (spouse) labels.set(partner, choose(partner, 'Husband', 'Wife', 'Spouse'));
    else if (!bloodSeen.has(`${partner}:up`) && !bloodSeen.has(`${partner}:down`) && !bloodSeen.has(`${partner}:across`)) labels.set(partner, 'Co-parent');
  }
  labels.set(reference, people.find(person => person.id === reference)?.self ? 'You' : 'Selected person');
  for (const person of people) if (!labels.has(person.id)) labels.set(person.id, 'Connection');
  return labels;
}
