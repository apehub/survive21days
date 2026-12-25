import { advanceAlert, type Alert, type AlertInput } from './alert';
import { clinicLight, clinicSight, type Doors, type Point } from './clinic';

const sightRange = 8;

export function senseClinic(state: Alert, at: Point, doors: Doors,
  people: readonly Point[], sounds: AlertInput['sounds'] = []): Alert {
  return senseClinicGroup(state, at, doors, people, sounds).alert;
}

// The index belongs only to this tick's sighting, never to sound or memory.
export function senseClinicGroup(state: Alert, at: Point, doors: Doors,
  people: readonly Point[], sounds: AlertInput['sounds']): {alert: Alert; index?: number} {
  let index: number | undefined;
  let best = sightRange;
  for (let i = 0; i < people.length; i++) {
    const person = people[i];
    const distance = Math.hypot(person.x - at.x, person.z - at.z);
    if (distance > best || (distance === best && index !== undefined)) continue;
    if (!clinicSight(at,person,doors)) continue;
    index = i;
    best = distance;
  }
  const visible = index === undefined ? undefined : people[index];
  const alert = advanceAlert(state, {at, light:clinicLight(at,doors), sounds, visible});
  return alert.intent === 'chase' ? {alert, index} : {alert};
}
