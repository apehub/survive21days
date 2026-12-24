import { advanceAlert, type Alert, type AlertInput } from './alert';
import { clinicLight, clinicSight, type Doors, type Point } from './clinic';

const sightRange = 8;

// Only visible positions may reach the alert model. Candidates can include the
// operator and residents; a louder drone is a sound, never a human sighting.
export function senseClinic(state: Alert, at: Point, doors: Doors,
  people: readonly Point[], sounds: AlertInput['sounds'] = []): Alert {
  let nearest: Point | undefined;
  let best = sightRange;
  for (const person of people) {
    const distance = Math.hypot(person.x - at.x, person.z - at.z);
    if (distance > best || (distance === best && nearest)) continue;
    if (!clinicSight(at,person,doors)) continue;
    nearest = person;
    best = distance;
  }
  return advanceAlert(state, {at, light:clinicLight(at), sounds, visible:nearest});
}
