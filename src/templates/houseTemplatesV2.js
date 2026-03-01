import templateSmall2Bed from './house/v2/small-2bed.json';
import templateOpenPlan from './house/v2/open-plan.json';
import templateTwoFloorFamily from './house/v2/two-floor-family.json';

const HOUSE_TEMPLATES_V2 = [
  templateSmall2Bed,
  templateOpenPlan,
  templateTwoFloorFamily,
];

export function getHouseTemplateV2ById(id) {
  return HOUSE_TEMPLATES_V2.find((t) => t.id === id) || null;
}

export function listHouseTemplatesV2() {
  return HOUSE_TEMPLATES_V2.slice();
}

export function isHouseTemplateV2(template) {
  return !!template
    && template.mode === 'house'
    && String(template.version) === '2'
    && typeof template.id === 'string'
    && typeof template.name === 'string'
    && template.data
    && Array.isArray(template.data.levels)
    && template.data.levels.length > 0;
}

export default HOUSE_TEMPLATES_V2;

