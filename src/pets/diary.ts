import type { PetTrait } from '../types';
import { FOOD_BY_ID, FRIEND_STEPS, ROOM_ITEM_BY_ID, SKILLS, TRAITS } from './data.ts';

/** One sentence for a diary code (see PetDiaryEntry). `day` is only news on the spot, not a diary line. */
export function describeEvent(what: string, name: string): string {
  const [kind, id = '', level = ''] = what.split(':');
  const skill = SKILLS.find((s) => s.id === id)?.name ?? 'a trick';
  switch (kind) {
    case 'family': return `${name} was already part of the family.`;
    case 'met': return `${name} moved in.`;
    case 'loves': return `Found a favourite food: ${FOOD_BY_ID.get(id)?.name ?? 'something tasty'}.`;
    case 'game': return id === 'fetch' ? 'Favourite game: throw the ball.' : 'Favourite game: hide and find.';
    case 'young': return `${name} is not a baby any more!`;
    case 'grown': return `${name} is grown up. Character: ${(TRAITS[id as PetTrait]?.name ?? 'one of a kind').toLowerCase()}.`;
    case 'skill': return `${name} learned ${skill}, level ${level}.`;
    case 'friend': return `You and ${name} are best friends.`;
    case 'gift': return `Look on your Room shelf for the ${ROOM_ITEM_BY_ID.get(id)?.name ?? 'gift'}.`;
    case 'hearts': return `${id} ${id === '1' ? 'heart' : 'hearts'}! ${FRIEND_STEPS[Number(id) - 1]?.about.replace('{name}', name) ?? ''}`;
    case 'day': return 'One more day together!';
    default: return '';
  }
}
