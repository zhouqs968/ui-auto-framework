import { listSkills } from '../src/skills/registry';

const skills = listSkills();
console.log(JSON.stringify({ total: skills.length, skills }, null, 2));
