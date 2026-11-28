// NCHS's vital statistics as published on data.cdc.gov, collected for the Statistical Abstract's Section 2 (Phase 5c):
// births, birth and fertility rates, births to unmarried women, deaths and death rates by cause, infant mortality and
// life expectancy, read from the tables in the data folder as printed. Each data.cdc.gov table is a tidy CSV (a year,
// some breakdowns, one or more value columns); `TABLES` says which column is which.
//
// Beside them, the trend tables of Health, United States, 2020–2021 (Excel, data through 2019; the later editions
// are served only by a Data Finder that refuses scripts): life expectancy, infant mortality, age-adjusted death rates
// by cause and suicide rates, read by their layout (`hus-across`: years across, groups as blocks of rows; `hus-down`:
// years down, groups as column headings) with rules per table for what a block, row and column say.
//
// And the life tables of the National Vital Statistics Reports (Excel, one workbook per group): the United States for
// 2018–2024 (single race; the editions before 2018 use bridged race and are not read) and each state for 2018–2022.
// Life expectancy and survivors are taken at the ages the Abstract prints (0, 1, 5, 10, … 100), states at birth only,
// rounded as NCHS prints them in the reports (life expectancy to one decimal, survivors whole; the spreadsheets carry
// more digits).
//
// These tables stop where NCHS stopped updating them (2013–2019); the later final years are in NCHS's reports (PDF)
// and CDC WONDER, not read. One series may be printed by two tables (the age-adjusted death rate from heart disease
// in "Age-adjusted Death Rates for Selected Major Causes of Death" and in "Leading Causes of Death"); each year is
// taken from the first table listed that prints it, and the description says which table gives which years. States
// are places of their national series (`measure`, `place`), as the demographic series are.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { nameProblems, MAX_NAME } from './series-names.js';
import { stateByName } from './population/places.js';
import { mirrorFile } from './data-dir.js';

export const NCHS_SERIES_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'data', 'nchs-series.json');
let cache = null;
/** Every series of these tables, from nchs-series.json ([] before it is built). */
export const nchsSeries = () => (cache ??= fs.existsSync(NCHS_SERIES_FILE) ? JSON.parse(fs.readFileSync(NCHS_SERIES_FILE, 'utf8')).series : []);

const VIEW = id => `https://data.cdc.gov/api/v3/views/${id}/export.csv`;
const HUS = name => `https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Publications/Health_US/hus20-21tables/${name}.xlsx`;
const urlOf = t => (t.url ?? (t.hus ? HUS(t.hus) : t.nvsr ? `https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Publications/NVSR/${t.nvsr}` : VIEW(t.id)));
const BIRTHS = 'births-deaths-marriages-and-divorces/births';
const DEATHS = 'births-deaths-marriages-and-divorces/deaths';
const LIFE = 'births-deaths-marriages-and-divorces/life-expectancy';
const MARRIAGES = 'births-deaths-marriages-and-divorces/marriages-and-divorces';
const GROUPS = ['race', 'race_scope', 'hispanic_origin', 'hispanic_subgroup'];
// The provisional estimates (Vital Statistics Rapid Release) say so, and over what span each rate is.
const PROV = ['estimate', 'rate_window'];

export const NCHS_MEASURES = {
  [`${BIRTHS}/births`]: { label: 'Births', dims: [...GROUPS, 'age', 'marital_status'] },
  [`${BIRTHS}/birth-rates`]: { label: 'Birth rates', dims: [...GROUPS, 'age', 'marital_status', ...PROV] },
  [`${BIRTHS}/fertility-rates`]: { label: 'Fertility rates', dims: [...GROUPS, ...PROV] },
  [`${BIRTHS}/share-of-births`]: { label: 'Share of births', dims: ['birth_characteristic', ...GROUPS, ...PROV] },
  [`${DEATHS}/deaths`]: { label: 'Deaths', dims: ['race', 'hispanic_origin', 'sex', 'age', 'cause_of_death'] },
  [`${DEATHS}/age-adjusted-death-rates`]: { label: 'Age-adjusted death rates', dims: ['race', 'race_scope', 'hispanic_origin', 'sex', 'age', 'cause_of_death', ...PROV] },
  [`${DEATHS}/death-rates`]: { label: 'Death rates', dims: ['race', 'race_scope', 'hispanic_origin', 'sex', 'age', 'cause_of_death', ...PROV] },
  [`${DEATHS}/infant-mortality-rates`]: { label: 'Infant mortality rates', dims: ['race', 'race_scope', 'hispanic_origin', 'race_of', 'infant_period', 'cause_of_death', ...PROV] },
  [`${MARRIAGES}/marriages`]: { label: 'Marriages', dims: [] },
  [`${MARRIAGES}/divorces`]: { label: 'Divorces', dims: [] },
  [`${LIFE}/life-expectancy`]: { label: 'Life expectancy', dims: ['race', 'race_scope', 'hispanic_origin', 'sex', 'life_age'] },
  [`${LIFE}/survivors-to-age`]: { label: 'Survivors to age', dims: ['race', 'race_scope', 'hispanic_origin', 'sex', 'life_age'] },
};

// ---------------------------------------------------------------------------
// Breakdowns as NCHS labels them.

// Race of the mother (births) or of the person (deaths). NCHS's older figures use bridged race; "Non-Hispanic, Single
// Race …" (from 2016) is one race alone, which `race_scope: alone` marks.
const RACES = {
  'all races': {}, 'all origins': {}, 'all races and origins': {}, white: { race: 'white' }, 'white total': { race: 'white' }, black: { race: 'black' }, 'black total': { race: 'black' },
  'american indian or alaska native': { race: 'american-indian' }, 'asian or pacific islander': { race: 'asian-pacific-islander' },
  'asian or pacific islander total': { race: 'asian-pacific-islander' },
  hispanic: { hispanic_origin: 'hispanic' }, 'hispanic total': { hispanic_origin: 'hispanic' },
  'non-hispanic white': { race: 'white', hispanic_origin: 'not-hispanic' }, 'non-hispanic black': { race: 'black', hispanic_origin: 'not-hispanic' },
  'non-hispanic, single race white': { race: 'white', race_scope: 'alone', hispanic_origin: 'not-hispanic' },
  'non-hispanic, single race black': { race: 'black', race_scope: 'alone', hispanic_origin: 'not-hispanic' },
  'non-hispanic, single race asian': { race: 'asian', race_scope: 'alone', hispanic_origin: 'not-hispanic' },
  'non-hispanic, single race american indian or alaska native': { race: 'american-indian', race_scope: 'alone', hispanic_origin: 'not-hispanic' },
  'non-hispanic, single race native hawaiian or pacific islander': { race: 'pacific-islander', race_scope: 'alone', hispanic_origin: 'not-hispanic' },
};
const raceOf = label => {
  const r = RACES[label.trim().toLowerCase()];
  if (!r) throw new Error(`nchs: no race for "${label}"`);
  return r;
};
const RACE_WORDS = { white: 'White', black: 'Black', 'american-indian': 'Native American', 'asian-pacific-islander': 'Asian/Pacific Islander',
  asian: 'Asian', 'pacific-islander': 'Pacific Islander' };
const RACE_TEXT = { white: 'White', black: 'Black', 'american-indian': 'American Indian or Alaska Native', 'asian-pacific-islander': 'Asian or Pacific Islander',
  asian: 'Asian', 'pacific-islander': 'Native Hawaiian or Other Pacific Islander' };
const SUBGROUPS = { mexican: ['Mexican', 'Mexican'], 'puerto rican': ['puerto-rican', 'Puerto Rican'], cuban: ['cuban', 'Cuban'],
  dominican: ['dominican', 'Dominican'], 'central and south american': ['central-south-american', 'Central and South American'],
  'other and unknown hispanic': ['other-hispanic', 'Other and Unknown Hispanic'] };
SUBGROUPS.mexican[0] = 'mexican';

/** "10-14 Years", "Less than 15 years", "40+ years", "15-44" → an age key as the census tables use them. */
function ageOf(label) {
  const l = label.trim().toLowerCase().replace(/–/g, '-').replace(/ years and over$/, '+').replace(/ years?$/, '');
  let m = /^(\d+)-(\d+)$/.exec(l);
  if (m) return `${m[1]}-${m[2]}`;
  m = /^(\d+)\+$/.exec(l);
  if (m) return `${m[1]}-over`;
  m = /^less than (\d+)$/.exec(l);
  if (m) return `under-${m[1]}`;
  throw new Error(`nchs: no age for "${label}"`);
}
const ageWords = key => (key.startsWith('under-') ? `Under ${key.slice(6)}` : key.endsWith('-over') ? `Aged ${key.slice(0, -5)} and Over` : `Aged ${key.replace('-', ' to ')}`);
const ageLabel = key => (key.startsWith('under-') ? `Under ${key.slice(6)}` : key.endsWith('-over') ? `${key.slice(0, -5)} and over` : key.replace('-', '–'));

const CAUSES = {
  accidents: 'unintentional-injuries', 'unintentional injuries': 'unintentional-injuries', cancer: 'cancer', 'heart disease': 'heart-disease',
  'influenza and pneumonia': 'influenza-and-pneumonia', stroke: 'stroke', "alzheimer's disease": 'alzheimers-disease', clrd: 'chronic-lower-respiratory-diseases',
  diabetes: 'diabetes', 'kidney disease': 'kidney-disease', suicide: 'suicide', 'all causes': null,
  // Health, United States's names (SlctMort), sub-causes as `parent / child`.
  'diseases of heart': 'heart-disease', 'diseases of heart / ischemic heart disease': 'ischemic-heart-disease',
  'cerebrovascular diseases': 'stroke', 'malignant neoplasms': 'cancer', 'malignant neoplasms / trachea, bronchus, and lung': 'lung-cancer',
  'malignant neoplasms / colon, rectum, and anus': 'colorectal-cancer', 'malignant neoplasms / prostate': 'prostate-cancer',
  'malignant neoplasms / breast': 'breast-cancer', 'chronic lower respiratory diseases': 'chronic-lower-respiratory-diseases',
  'chronic liver disease and cirrhosis': 'liver-disease', 'diabetes mellitus': 'diabetes',
  'human immunodeficiency virus (hiv) disease': 'hiv', 'unintentional injuries / motor vehicle-related injuries': 'motor-vehicle-injuries',
  'unintentional injuries / poisoning': 'unintentional-poisoning', 'nephritis, nephrotic syndrome and nephrosis': 'kidney-disease', homicide: 'homicide',
  // The provisional estimates' names (VSRR); falls are counted for people aged 65 and over only.
  'alzheimer disease': 'alzheimers-disease', 'covid-19': 'covid-19', 'drug overdose': 'drug-overdose', 'falls, ages 65 and over': 'falls',
  'firearm-related injury': 'firearm-injuries', 'hiv disease': 'hiv', hypertension: 'hypertension', 'parkinson disease': 'parkinsons-disease',
  'pneumonitis due to solids and liquids': 'pneumonitis',
  // Infant deaths by cause (per 100,000 live births).
  'congenital malformations': 'congenital-malformations', 'maternal complications': 'maternal-complications',
  'short gestation/low birthweight': 'short-gestation', sids: 'sids', 'unintentional injury': 'unintentional-injuries',
  // Health, United States's leading causes (LCODRace, LCODAge), 1980 (ICD-9 titles) and 2019 (ICD-10). A title NCHS
  // renamed at the revision is one cause, as its own trend tables treat it (its footnote: COPD was renamed CLRD in 1999).
  'chronic obstructive pulmonary diseases': 'chronic-lower-respiratory-diseases', 'pneumonia and influenza': 'influenza-and-pneumonia', atherosclerosis: 'atherosclerosis',
  'certain conditions originating in the perinatal period': 'perinatal-conditions', 'essential hypertension and hypertensive renal disease': 'hypertension',
  septicemia: 'septicemia', anemias: 'anemias', meningitis: 'meningitis', 'meningococcal infection': 'meningococcal-infection',
  'congenital anomalies': 'congenital-malformations', 'congenital malformations, deformations and chromosomal abnormalities': 'congenital-malformations',
  'sudden infant death syndrome': 'sids', 'disorders relating to short gestation and unspecified low birth weight': 'short-gestation',
  'disorders related to short gestation and low birth weight': 'short-gestation', 'newborn affected by maternal complications of pregnancy': 'maternal-complications',
  'newborn affected by complications of placenta, cord and membranes': 'placenta-complications', 'respiratory distress syndrome': 'respiratory-distress',
  'respiratory distress of newborn': 'respiratory-distress', 'intrauterine hypoxia and birth asphyxia': 'intrauterine-hypoxia', 'birth trauma': 'birth-trauma',
  'bacterial sepsis of newborn': 'newborn-sepsis', 'diseases of circulatory system': 'circulatory-diseases', 'necrotizing enterocolitis of newborn': 'necrotizing-enterocolitis',
  'benign neoplasms': 'benign-neoplasms', 'in situ neoplasms, benign neoplasms and neoplasms of uncertain or unknown behavior': 'other-neoplasms',
  "parkinson's disease": 'parkinsons-disease',
};
const CAUSE_NAMES = { 'unintentional-injuries': 'Unintentional Injuries', cancer: 'Cancer', 'heart-disease': 'Heart Disease',
  'influenza-and-pneumonia': 'Influenza and Pneumonia', stroke: 'Stroke', 'alzheimers-disease': 'Alzheimer’s Disease',
  'chronic-lower-respiratory-diseases': 'Chronic Lung Disease', diabetes: 'Diabetes', 'kidney-disease': 'Kidney Disease', suicide: 'Suicide',
  'ischemic-heart-disease': 'Ischemic Heart Disease', 'lung-cancer': 'Lung Cancer', 'colorectal-cancer': 'Colorectal Cancer',
  'prostate-cancer': 'Prostate Cancer', 'breast-cancer': 'Breast Cancer', 'liver-disease': 'Chronic Liver Disease', hiv: 'HIV Disease',
  'motor-vehicle-injuries': 'Motor Vehicle Injuries', 'unintentional-poisoning': 'Unintentional Poisoning', homicide: 'Homicide',
  'covid-19': 'COVID-19', 'drug-overdose': 'Drug Overdoses', falls: 'Falls', 'firearm-injuries': 'Firearm Injuries', hypertension: 'Hypertension',
  'parkinsons-disease': 'Parkinson’s Disease', pneumonitis: 'Pneumonitis from Inhaled Food or Liquid', 'congenital-malformations': 'Birth Defects',
  'maternal-complications': 'Maternal Complications', 'short-gestation': 'Preterm Birth and Low Birthweight', sids: 'Sudden Infant Death Syndrome',
  atherosclerosis: 'Atherosclerosis', 'perinatal-conditions': 'Conditions Arising Around Birth',
  septicemia: 'Septicemia', anemias: 'Anemia', meningitis: 'Meningitis', 'meningococcal-infection': 'Meningococcal Infection',
  'placenta-complications': 'Complications of the Placenta, Cord and Membranes', 'respiratory-distress': 'Respiratory Distress of Newborns',
  'intrauterine-hypoxia': 'Lack of Oxygen Before or During Birth', 'birth-trauma': 'Birth Injuries', 'newborn-sepsis': 'Bacterial Sepsis of Newborns',
  'circulatory-diseases': 'Circulatory Diseases', 'necrotizing-enterocolitis': 'Necrotizing Enterocolitis', 'benign-neoplasms': 'Benign Tumors',
  'other-neoplasms': 'Benign and Other Noncancerous Tumors' };
// Descriptions keep NCHS's terms where the name shortens them.
const CAUSE_TEXT = { 'chronic-lower-respiratory-diseases': 'chronic lower respiratory diseases (chronic lung disease)',
  'lung-cancer': 'cancer of the trachea, bronchus and lung', 'colorectal-cancer': 'cancer of the colon, rectum and anus',
  'liver-disease': 'chronic liver disease and cirrhosis', hiv: 'human immunodeficiency virus (HIV) disease',
  'kidney-disease': 'kidney disease (nephritis, nephrotic syndrome and nephrosis)', 'unintentional-poisoning': 'unintentional poisoning',
  'motor-vehicle-injuries': 'motor vehicle-related injuries', 'covid-19': 'COVID-19', 'drug-overdose': 'drug overdoses',
  'firearm-injuries': 'firearm-related injuries', falls: 'falls', 'parkinsons-disease': 'Parkinson’s disease',
  pneumonitis: 'pneumonitis due to solids and liquids (inhaled food or liquid)', 'congenital-malformations': 'congenital malformations (birth defects)',
  'maternal-complications': 'maternal complications of pregnancy', 'short-gestation': 'short gestation and low birthweight',
  sids: 'sudden infant death syndrome (SIDS)',
  'perinatal-conditions': 'certain conditions originating in the perinatal period', 'placenta-complications': 'complications of placenta, cord and membranes',
  'respiratory-distress': 'respiratory distress of newborns', 'intrauterine-hypoxia': 'intrauterine hypoxia and birth asphyxia', 'birth-trauma': 'birth trauma',
  'newborn-sepsis': 'bacterial sepsis of newborns', 'circulatory-diseases': 'diseases of the circulatory system', 'benign-neoplasms': 'benign neoplasms',
  'other-neoplasms': 'in situ, benign and uncertain neoplasms', anemias: 'anemias' };
// What the provisional birth indicators measure, per 100 births: [name, description].
const BIRTH_CHARACTERISTICS = {
  cesarean: ['Cesarean Delivery Rate', 'births delivered by cesarean, per 100 live births'],
  'low-risk-cesarean': ['Low-Risk Cesarean Delivery Rate', 'cesarean deliveries among low-risk births (first births, single, head first, at full term), per 100 such births'],
  vbac: ['Vaginal Birth After Cesarean Rate', 'vaginal births to women who had a cesarean before (VBAC), per 100 births to such women'],
  preterm: ['Preterm Birth Rate', 'births before 37 weeks of pregnancy (preterm), per 100 live births'],
  'early-preterm': ['Early Preterm Birth Rate', 'births before 34 weeks of pregnancy (early preterm), per 100 live births'],
  'late-preterm': ['Late Preterm Birth Rate', 'births at 34 to 36 weeks of pregnancy (late preterm), per 100 live births'],
  'early-term': ['Early Term Birth Rate', 'births at 37 to 38 weeks of pregnancy (early term), per 100 live births'],
  'full-term': ['Full Term Birth Rate', 'births at 39 to 40 weeks of pregnancy (full term), per 100 live births'],
  'late-term': ['Late Term Birth Rate', 'births at 41 weeks of pregnancy (late term), per 100 live births'],
  'low-birthweight': ['Low Birthweight Rate', 'babies born weighing less than 2,500 grams (low birthweight), per 100 live births'],
  medicaid: ['Share of Births Paid by Medicaid', 'births whose delivery was paid for by Medicaid, per 100 live births'],
  nicu: ['NICU Admission Rate', 'newborns admitted to a neonatal intensive care unit (NICU), per 100 live births'],
};
const BIRTH_INDICATORS = { cesarean: 'cesarean', 'low-risk cesarean': 'low-risk-cesarean', 'vaginal birth after cesarean delivery': 'vbac',
  'total preterm (<37 weeks)': 'preterm', 'early preterm (<34 weeks)': 'early-preterm', 'late preterm (34-36 weeks)': 'late-preterm',
  'early term (37-38 weeks)': 'early-term', 'full term (39-40 weeks)': 'full-term', 'late term (41 weeks)': 'late-term',
  'low birthweight (less than 2,500g)': 'low-birthweight', medicaid: 'medicaid', 'nicu admission': 'nicu' };

const causeText = key => CAUSE_TEXT[key] ?? CAUSE_NAMES[key].toLowerCase().replace('alzheimer’s', 'Alzheimer’s');
const causeOf = label => {
  const k = label.trim().toLowerCase();
  if (!(k in CAUSES)) throw new Error(`nchs: no cause for "${label}"`);
  return CAUSES[k] ? { cause_of_death: CAUSES[k] } : {};
};

/** NCHS's breakdowns ({ id: { label, values } }); races, ages and sexes join those already defined. */
export function nchsDimensions() {
  const ages = {};
  for (const s of nchsSeries()) if (s.labels?.age) ages[s.labels.age] = ageLabel(s.labels.age);
  return {
    race: { label: 'Race and ethnicity', values: { 'asian-pacific-islander': 'Asian and Pacific Islander', ...RACE_TEXT } },
    hispanic_subgroup: { label: 'Hispanic origin group', values: Object.fromEntries(Object.values(SUBGROUPS).map(([k, l]) => [k, l])) },
    age: { label: 'Age', values: ages },
    marital_status: { label: 'Marital status', values: { unmarried: 'Unmarried' } },
    cause_of_death: { label: 'Cause of death', values: Object.fromEntries(Object.keys(CAUSE_NAMES).map(k => [k, causeText(k)[0].toUpperCase() + causeText(k).slice(1)])) },
    infant_period: { label: 'Infant or neonatal', values: { neonatal: 'Neonatal (under 28 days)', 'early-neonatal': 'Early neonatal (under 7 days)', postneonatal: 'Postneonatal (28 days to 1 year)' } },
    race_of: { label: 'Race of', values: { child: 'The child', mother: 'The mother' } },
    life_age: { label: 'From age', values: Object.fromEntries(LIFE_AGES.filter(Boolean).map(a => [`at-${a}`, `Age ${a}`])) },
    race_scope: { label: 'Race counted', values: { alone: 'One race alone' } },
    estimate: { label: 'Estimate', values: { provisional: 'Provisional' } },
    rate_window: { label: 'Rate over', values: { 'twelve-months': 'The 12 months ending with the quarter', quarter: 'The quarter (at an annual rate)' } },
    birth_characteristic: { label: 'Births', values: Object.fromEntries(Object.entries(BIRTH_CHARACTERISTICS).map(([k, [, text]]) => [k, text[0].toUpperCase() + text.slice(1)])) },
    hispanic_origin: { label: 'Hispanic origin', values: { hispanic: 'Hispanic (of any race)', 'not-hispanic': 'Not Hispanic' } },
    sex: { label: 'Sex', values: { men: 'Men', women: 'Women' } },
  };
}

// ---------------------------------------------------------------------------
// What each kind of series is called. `who(l)` is the group in words ("Non-Hispanic Black", "Cuban").

function who(l) {
  if (l.hispanic_subgroup) return SUBGROUPS[Object.keys(SUBGROUPS).find(k => SUBGROUPS[k][0] === l.hispanic_subgroup)][1];
  const origin = l.hispanic_origin === 'hispanic' ? 'Hispanic' : l.hispanic_origin === 'not-hispanic' ? 'Non-Hispanic' : '';
  const race = l.race ? `${l.race_scope === 'alone' ? 'Single-Race ' : ''}${RACE_WORDS[l.race]}` : '';
  return [origin, race].filter(Boolean).join(' ');
}
function whoText(l) {
  if (l.hispanic_subgroup) return `${SUBGROUPS[Object.keys(SUBGROUPS).find(k => SUBGROUPS[k][0] === l.hispanic_subgroup)][1]} (Hispanic)`;
  const origin = l.hispanic_origin === 'hispanic' ? 'Hispanic' : l.hispanic_origin === 'not-hispanic' ? 'non-Hispanic' : '';
  const race = l.race ? `${RACE_TEXT[l.race]}${l.race_scope === 'alone' ? ' (one race alone)' : ''}` : '';
  return [origin, race].filter(Boolean).join(' ');
}
const SEX = { men: ['Males', 'males'], women: ['Females', 'females'] };
/** " of Non-Hispanic Black Males", " of Hispanic People"; "" for everyone (or " of People" where an age follows). */
const groupWords = (l, aged = false) => {
  const group = who(l);
  if (l.sex) return ` of ${group ? `${group} ` : ''}${SEX[l.sex][0]}`;
  return group ? ` of ${group} People` : aged ? ' of People' : '';
};
// A cause as it reads before "Death Rate" (shorter than in "Deaths from …").
const CAUSE_RATE = { 'influenza-and-pneumonia': 'Flu and Pneumonia', 'unintentional-injuries': 'Unintentional Injury',
  'motor-vehicle-injuries': 'Motor Vehicle Crash', 'unintentional-poisoning': 'Accidental Poisoning', 'liver-disease': 'Liver Disease',
  'alzheimers-disease': 'Alzheimer’s', hiv: 'HIV', 'drug-overdose': 'Drug Overdose', 'firearm-injuries': 'Firearm', falls: 'Fall',
  pneumonitis: 'Pneumonitis', 'parkinsons-disease': 'Parkinson’s', 'short-gestation': 'Preterm and Low Birthweight', sids: 'SIDS',
  'congenital-malformations': 'Birth Defect' };
const rateWords = cause => (cause === 'suicide' ? 'Suicide Rate' : `${cause ? `${CAUSE_RATE[cause] ?? CAUSE_NAMES[cause]} ` : ''}Death Rate`);
// Whose deaths: " of Black Males", " of People Aged 25 to 44", " of Infants".
const among = l => {
  if (l.age) return l.age === 'under-1' ? ' of Infants' : ` of People ${ageWords(l.age)}`;
  if (!l.sex && !who(l)) return '';
  return ` of ${who(l) ? `${who(l)} ` : ''}${l.sex ? SEX[l.sex][0] : 'People'}`;
};
const amongText = l => {
  if (l.age) return l.age === 'under-1' ? ' of infants under 1 year old' : ` of people ${ageWords(l.age).toLowerCase()}`;
  if (!l.sex && !whoText(l)) return '';
  return ` of ${whoText(l) ? `${whoText(l)} ` : ''}${l.sex ? SEX[l.sex][1] : 'people'}`;
};
// Falls are counted for people 65 and over only: their overall rates name the age after the group, briefly.
const falls65 = l => l.cause_of_death === 'falls' && l.age === '65-over';
const slugParts = l => [l.marital_status, l.hispanic_origin === 'hispanic' && !l.hispanic_subgroup ? 'hispanic' : l.hispanic_origin === 'not-hispanic' ? 'non-hispanic' : null,
  l.race, l.race_scope === 'alone' ? 'single-race' : null, l.race_of && `race-of-${l.race_of}`, l.hispanic_subgroup, l.sex, l.age && `age-${l.age}`,
  l.cause_of_death, l.infant_period, l.life_age, l.birth_characteristic, l.estimate, l.rate_window];
const slugOf = (prefix, l) => [prefix, ...slugParts(l)].filter(Boolean).join('--');

const KINDS = {
  births: {
    measure: `${BIRTHS}/births`, unit: 'births', prefix: 'births',
    name: l => {
      const group = who(l);
      const mothers = `${l.marital_status ? 'Unmarried ' : ''}${group ? `${group} ` : ''}Mothers`;
      return group || l.marital_status || l.age ? `Births to ${mothers}${l.age ? ` ${ageWords(l.age)}` : ''}` : 'Births';
    },
    what: l => `the number of live births${l.marital_status || whoText(l) || l.age ? ` to ${l.marital_status ? 'unmarried ' : ''}${whoText(l) ? `${whoText(l)} ` : ''}mothers${l.age ? ` ${ageWords(l.age).toLowerCase()}` : ''}` : ''}`,
  },
  birthRate: {
    measure: `${BIRTHS}/birth-rates`, unit: 'per-1000', prefix: 'birth-rate',
    name: l => {
      const group = who(l);
      if (l.age || l.marital_status) return `Birth Rate for ${l.marital_status ? 'Unmarried ' : ''}${group ? `${group} ` : ''}Females ${ageWords(l.age)}`;
      return group ? `Birth Rate of the ${group} Population` : 'Birth Rate';
    },
    what: l => (l.age || l.marital_status
      ? `live births per 1,000 ${l.marital_status ? 'unmarried ' : ''}${whoText(l) ? `${whoText(l)} ` : ''}females ${ageWords(l.age).toLowerCase()}`
      : `live births per 1,000 ${whoText(l) ? `${whoText(l)} ` : ''}population (the crude birth rate)`),
  },
  fertility: {
    measure: `${BIRTHS}/fertility-rates`, unit: 'per-1000', prefix: 'fertility-rate',
    name: l => `General Fertility Rate${who(l) ? ` of ${who(l)} Women` : ''}`,
    what: l => `live births per 1,000 ${whoText(l) ? `${whoText(l)} ` : ''}women aged 15 to 44 (the general fertility rate)`,
  },
  deaths: {
    measure: `${DEATHS}/deaths`, unit: 'deaths', prefix: 'deaths',
    // "Deaths from Cancer", "Deaths of Black Males from Cancer", "Deaths of Infants"; everyone's total is from All Causes.
    // A name past the limit takes the cause's short form ("Flu and Pneumonia").
    name: l => {
      const name = cause => `Deaths${among(l)}${cause ? ` from ${cause}` : among(l) ? '' : ' from All Causes'}`;
      const long = name(CAUSE_NAMES[l.cause_of_death]);
      return long.length > MAX_NAME ? name(CAUSE_RATE[l.cause_of_death]) : long;
    },
    what: l => `the number of deaths${amongText(l)}${l.cause_of_death ? ` with ${causeText(l.cause_of_death)} as the underlying cause` : ''}`,
  },
  ageAdjusted: {
    measure: `${DEATHS}/age-adjusted-death-rates`, unit: 'per-100k', prefix: 'age-adjusted-death-rate',
    // NCHS's headline rate, so the name leaves "age-adjusted" to the description: "Lung Cancer Death Rate of Black
    // Males", "Suicide Rate of Females"; the crude and age-specific rates say so.
    name: l => (falls65(l) ? `${rateWords(l.cause_of_death)}${groupWords(l)} (65 and Over)` : `${rateWords(l.cause_of_death)}${groupWords(l, Boolean(l.age))}${l.age ? ` ${ageWords(l.age)}` : ''}`),
    what: l => `deaths${l.cause_of_death ? ` from ${causeText(l.cause_of_death)}` : ''} per 100,000 ${[whoText(l), l.sex ? SEX[l.sex][1] : l.age ? 'people' : 'population'].filter(Boolean).join(' ')}${l.age ? ` ${ageWords(l.age).toLowerCase()}` : ''}, age-adjusted to the 2000 standard population`,
  },
  deathRate: {
    measure: `${DEATHS}/death-rates`, unit: 'per-100k', prefix: 'death-rate',
    // Falls are counted for people 65 and over, so their all-ages crude rate carries that age and still says Crude.
    name: l => falls65(l) ? `Crude ${rateWords(l.cause_of_death)}${groupWords(l)} (65 and Over)` : `${l.age ? '' : 'Crude '}${rateWords(l.cause_of_death)}${groupWords(l, Boolean(l.age))}${l.age ? ` ${ageWords(l.age)}` : ''}`,
    what: l => `deaths${l.cause_of_death ? ` from ${causeText(l.cause_of_death)}` : ''} per 100,000 ${[whoText(l), l.sex ? SEX[l.sex][1] : l.age ? 'people' : 'population'].filter(Boolean).join(' ')}${l.age ? ` ${ageWords(l.age).toLowerCase()}` : ' of all ages (the crude rate)'}`,
  },
  infant: {
    measure: `${DEATHS}/infant-mortality-rates`, unit: 'per-1000-births', prefix: 'infant-mortality-rate',
    name: l => `${who(l) ? `${who(l)} ` : ''}${{ neonatal: 'Neonatal', 'early-neonatal': 'Early Neonatal', postneonatal: 'Postneonatal' }[l.infant_period] ?? 'Infant'} Mortality Rate${l.race_of ? ` (Race of ${l.race_of === 'child' ? 'Child' : 'Mother'})` : ''}`,
    what: l => `deaths of ${whoText(l) ? `${whoText(l)} ` : ''}infants ${{ neonatal: 'under 28 days old', 'early-neonatal': 'under 7 days old', postneonatal: 'aged 28 days to 1 year' }[l.infant_period] ?? 'under 1 year old'} per 1,000 live births${l.race_of ? `, by the race of the ${l.race_of}` : ''}`,
  },
  share: {
    measure: `${BIRTHS}/share-of-births`, unit: '%', prefix: 'share-of-births', form: 'share-of-total',
    name: l => `${BIRTH_CHARACTERISTICS[l.birth_characteristic][0]}${who(l) ? ` for ${who(l)} Mothers` : ''}`,
    what: l => `${BIRTH_CHARACTERISTICS[l.birth_characteristic][1]}${whoText(l) ? `, for ${whoText(l)} mothers` : ''}`,
  },
  infantCause: {
    measure: `${DEATHS}/infant-mortality-rates`, unit: 'per-100k-births', prefix: 'infant-death-rate',
    name: l => `Infant ${CAUSE_RATE[l.cause_of_death] ?? CAUSE_NAMES[l.cause_of_death]} Death Rate`,
    what: l => `deaths of infants under 1 year old from ${causeText(l.cause_of_death)} per 100,000 live births`,
  },
  // Marriages and divorces (with annulments), counted where they took place; NCHS calls the counts provisional.
  marriages: { measure: `${MARRIAGES}/marriages`, unit: 'marriages', prefix: 'marriages', form: 'level', name: () => 'Marriages', what: () => 'the number of marriages, by state of occurrence' },
  marriageRate: { measure: `${MARRIAGES}/marriages`, unit: 'per-1000', prefix: 'marriage-rate', name: () => 'Marriage Rate', what: () => 'marriages per 1,000 total population, by state of occurrence' },
  divorces: { measure: `${MARRIAGES}/divorces`, unit: 'divorces', prefix: 'divorces', form: 'level', name: () => 'Divorces', what: () => 'the number of divorces and annulments, by state of occurrence' },
  divorceRate: { measure: `${MARRIAGES}/divorces`, unit: 'per-1000', prefix: 'divorce-rate', name: () => 'Divorce Rate', what: () => 'divorces and annulments per 1,000 total population, by state of occurrence' },
  life: {
    measure: `${LIFE}/life-expectancy`, unit: 'life-years', prefix: 'life-expectancy',
    name: l => `Life Expectancy at ${l.life_age ? `Age ${l.life_age.slice(3)}` : 'Birth'}${groupWords(l)}`,
    what: l => (l.life_age
      ? `the average number of further years a ${[whoText(l), l.sex ? (l.sex === 'men' ? 'male' : 'female') : 'person'].filter(Boolean).join(' ')} aged ${l.life_age.slice(3)} in the year would live at that year’s death rates`
      : `the average number of years a ${[whoText(l), l.sex ? (l.sex === 'men' ? 'male' : 'female') : 'person'].filter(Boolean).join(' ')} born in the year would live at that year’s death rates`),
  },
  survivors: {
    measure: `${LIFE}/survivors-to-age`, unit: 'per-100k-born', prefix: 'survivors',
    name: l => `Survivors to Age ${l.life_age.slice(3)}${groupWords(l)}`,
    what: l => `of 100,000 ${[whoText(l), l.sex ? (l.sex === 'men' ? 'males' : 'females') : 'people'].filter(Boolean).join(' ')} born, the number who would live to age ${l.life_age.slice(3)} at the year’s death rates (the life table’s l(x))`,
  },
};

// ---------------------------------------------------------------------------
// The tables, in the order they are read. `values` maps a value column to its kind; `rows(r)` gives the labels of a
// row (null to skip it); `state` names the column holding a state, whose rows become place series.

// Health, United States's groups: "Male", "White, not Hispanic or Latino", "Black or African-American female, not
// Hispanic or Latina", "Hispanic or Latino male", "Race of mother: White".
const HUS_RACES = [['white', 'white'], ['black( or african.american)?', 'black'], ['american indian or alaska native', 'american-indian'],
  ['asian or pacific islander', 'asian-pacific-islander'], ['native hawaiian or other pacific islander', 'pacific-islander'], ['asian', 'asian']];
function husGroup(label) {
  let l = label.toLowerCase().replace(/\s+/g, ' ').trim();
  if (/^(all people|all races|all persons)$/.test(l)) return {};
  const labels = {};
  const of = /^race of (child|mother): (.*)$/.exec(l);
  if (of) { labels.race_of = of[1]; l = of[2]; }
  if (/\bfemale\b/.test(l)) labels.sex = 'women';
  else if (/\bmale\b/.test(l)) labels.sex = 'men';
  l = l.replace(/\b(fe)?male\b/, '').replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim();
  if (/,? not hispanic( or latin[oa])?$/.test(l)) { labels.hispanic_origin = 'not-hispanic'; l = l.replace(/,? not hispanic( or latin[oa])?$/, '').trim(); }
  if (/^hispanic( or latin[oa])?$/.test(l)) labels.hispanic_origin = 'hispanic';
  else if (l) {
    const race = HUS_RACES.find(([re]) => new RegExp(`^${re}$`).test(l));
    if (!race) throw new Error(`nchs: no group for "${label}"`);
    labels.race = race[1];
  }
  return labels;
}
const husCause = rowPath => {
  const k = rowPath.map(x => x.toLowerCase()).join(' / ');
  if (!(k in CAUSES)) throw new Error(`nchs: no cause for "${rowPath.join(' / ')}"`);
  return CAUSES[k] ? { cause_of_death: CAUSES[k] } : {};
};

const both = label => (/^both sexes$/i.test(label) ? {} : /^male$/i.test(label) ? { sex: 'men' } : /^female$/i.test(label) ? { sex: 'women' } : null);

export const TABLES = [
  { id: 'e6fc-ccez', title: 'NCHS - Births and General Fertility Rates: United States', abstract: [78],
    values: { 'Birth Number': 'births', 'General Fertility Rate': 'fertility', 'Crude Birth Rate': 'birthRate' }, rows: () => ({}) },
  { id: '89yk-m38d', title: 'NCHS - Natality Measures for Females by Race and Hispanic Origin: United States', abstract: [79, 80],
    values: { 'Live Births': 'births', 'Birth Rate': 'birthRate', 'Fertility Rate': 'fertility' }, rows: r => raceOf(r.Race) },
  { id: 's54h-bixi', title: 'NCHS - Natality Measures for Females by Hispanic Origin Subgroup: United States', abstract: [79],
    values: { 'Live Births': 'births', 'Birth Rates': 'birthRate', 'Fertility Rates': 'fertility' },
    rows: r => ({ hispanic_origin: 'hispanic', hispanic_subgroup: SUBGROUPS[r['Hispanic Origin'].trim().toLowerCase()][0] }) },
  { id: 'yt7u-eiyg', title: 'NCHS - Birth Rates for Females by Age Group: United States', abstract: [80],
    values: { 'Birth Rate': 'birthRate' }, rows: r => ({ age: ageOf(r['Age Group']) }) },
  { id: 'e8kx-wbww', title: 'NCHS - Teen Birth Rates for Females by Age Group, Race, and Hispanic Origin: United States', abstract: [84],
    values: { 'Birth Rate': 'birthRate' }, rows: r => ({ ...raceOf(r['Race or Hispanic Origin']), age: ageOf(r['Age Group']) }) },
  { id: 'y268-sna3', title: 'NCHS - U.S. and State Trends on Teen Births', abstract: [84, 89], state: 'State',
    values: { 'State Rate': 'birthRate' }, rows: r => ({ age: ageOf(r['Age Group (Years)']) }) },
  { id: 'g6qk-ngsf', title: 'NCHS - Births to Unmarried Women by Age Group: United States', abstract: [85],
    values: { 'Number of Births': 'births' }, rows: r => ({ marital_status: 'unmarried', age: ageOf(r['Age Group']) }) },
  { id: '6tkz-y37d', title: 'NCHS - Birth Rates for Unmarried Women by Age, Race, and Hispanic Origin: United States', abstract: [85],
    values: { 'Birth Rate': 'birthRate' }, rows: r => ({ marital_status: 'unmarried', ...raceOf(r['Race or Hispanic Origin']), age: ageOf(r['Age Group']) }) },
  { id: 'jvf6-ix4w', title: 'NCHS - Nonmarital Birth Rates, by Age Group for All Women Age 15-44: United States, 1970-2013', abstract: [85],
    values: { 'Birth Rate': 'birthRate' }, rows: r => ({ marital_status: 'unmarried', ...raceOf(r.Race), age: ageOf(r.Age) }) },
  { id: 'w9j2-ggv5', title: 'NCHS - Death rates and life expectancy at birth', abstract: [104, 111],
    values: { 'Average Life Expectancy (Years)': 'life', 'Age-adjusted Death Rate': 'ageAdjusted' },
    rows: r => ({ ...raceOf(r.Race), ...both(r.Sex) }) },
  { id: '6rkc-nb2q', title: 'NCHS - Age-adjusted Death Rates for Selected Major Causes of Death', abstract: [117],
    values: { 'Age Adjusted Death Rate': 'ageAdjusted' }, rows: r => causeOf(r.Cause) },
  { id: 'bi63-dtpu', title: 'NCHS - Leading Causes of Death: United States', abstract: [113, 123], state: 'State',
    values: { Deaths: 'deaths', 'Age-adjusted Death Rate': 'ageAdjusted' }, rows: r => causeOf(r['Cause Name']) },
  { id: 'v6ab-adf5', title: 'NCHS - Childhood Mortality Rates', abstract: [110],
    values: { 'Death Rate': 'deathRate' }, rows: r => ({ age: ageOf(r['Age Group']) }) },
  { id: 'epev-k6ss', title: 'NCHS - Infant and neonatal mortality rates: United States, 1915-2013', abstract: [114, 115],
    values: { 'Mortality Rate': 'infant' }, rows: r => (/neonatal/i.test(r.Type) ? { infant_period: 'neonatal' } : {}) },
  { id: 'ddsk-zebd', title: 'NCHS - Infant Mortality Rates, by Race: United States, 1915-2013', abstract: [115],
    values: { 'Infant Mortality Rate': 'infant' }, rows: r => raceOf(r.Race) },
  // Health, United States, 2020–2021. `cell({ block, path, column })` → { kind, labels } or null.
  { id: 'hus-lexpmort', hus: 'LExpMort', layout: 'hus-down', abstract: [104],
    cell: ({ block, column: [group, sex] }) => ({ kind: 'life', labels: { ...husGroup(group), ...both(sex), ...{ 'at birth': {}, 'at 65 years': { life_age: 'at-65' }, 'at 75 years': { life_age: 'at-75' } }[block.toLowerCase()] } }) },
  { id: 'hus-immort', hus: 'IMMort', layout: 'hus-down', abstract: [114, 115],
    cell: ({ block, column: [period, under] }) => ({ kind: 'infant', labels: { ...husGroup(block),
      ...(period === 'Infant' ? {} : period === 'Postneonatal' ? { infant_period: 'postneonatal' } : under === 'Under 7 days' ? { infant_period: 'early-neonatal' } : { infant_period: 'neonatal' }) } }) },
  { id: 'hus-slctmort', hus: 'SlctMort', layout: 'hus-across', abstract: [117, 124, 125, 126, 129],
    cell: ({ block, path }) => ({ kind: 'ageAdjusted', labels: { ...husGroup(block), ...husCause(path) } }) },
  { id: 'hus-suicmort', hus: 'SuicMort', layout: 'hus-across', abstract: [128],
    cell: ({ block, label }) => {
      const group = { ...husGroup(block), cause_of_death: 'suicide' };
      if (/^all ages, age adjusted$/i.test(label)) return { kind: 'ageAdjusted', labels: group };
      if (/^all ages, crude$/i.test(label)) return { kind: 'deathRate', labels: group };
      return { kind: 'deathRate', labels: { ...group, age: ageOf(label) } };
    } },
];
for (const t of TABLES) if (t.hus) t.title = `Health, United States, 2020–2021, Table ${t.hus}`;

// Health, United States's leading causes of death, 1980 and 2019: blocks of a group (LCODRace) or an age (LCODAge),
// each with its deaths from all causes and from its ten leading causes in each year. The causes differ by year (a
// series has a value only in the years it ranks); the ranks themselves are not loaded.
const lcodAge = label => (/^under 1 year$/i.test(label) ? { age: 'under-1' } : { age: ageOf(label) });
TABLES.push(
  { id: 'hus-lcodrace', hus: 'LCODRace', layout: 'hus-lcod', abstract: [118, 119, 120], block: husGroup },
  { id: 'hus-lcodage', hus: 'LCODAge', layout: 'hus-lcod', abstract: [121, 122], block: lcodAge },
);
for (const t of TABLES) if (t.hus) t.title = `Health, United States, 2020–2021, Table ${t.hus}`;

// Marriages and divorces: NCHS's national table (marriages, then divorces: year, count, population, rate; a year's
// footnote mark is printed after it, "20141") and its two state tables (years across). www.cdc.gov refuses scripts, so
// these are the Internet Archive's captures of the 2023 editions (2026-10-22); the 2024 national edition is a PDF only.
const MD = name => `https://www.cdc.gov/nchs/data/dvs/marriage-divorce/${name}`;
TABLES.push(
  { id: 'md-national', url: MD('national-marriage-divorce-rates-00-23.xlsx'), layout: 'md-national', abstract: [78, 133],
    title: 'NCHS - Provisional number of marriages and divorces and their rates: United States, 2000-2023',
    note: ' The national figures leave out states that do not report, as NCHS’s footnotes name them (divorces: California, Hawaii, Indiana, Minnesota and New Mexico since 2017; marriages: Georgia in 2013–2014, Louisiana in 2006).' },
  { id: 'md-state-marriage', url: MD('state-marriage-rates-90-95-00-23.xlsx'), layout: 'md-state', kind: 'marriageRate', abstract: [133],
    title: 'NCHS - Marriage rates by State: 1990, 1995, and 2000-2023' },
  { id: 'md-state-divorce', url: MD('state-divorce-rates-90-95-00-23.xlsx'), layout: 'md-state', kind: 'divorceRate', abstract: [133],
    title: 'NCHS - Divorce rates by State: 1990, 1995, and 2000-2023' },
);

// The Vital Statistics Rapid Release's quarterly provisional estimates (data.cdc.gov), the years the final tables
// above no longer reach. Each is a separate series from the final figures, never joined: provisional, quarterly,
// and labelled so (`estimate`, `rate_window`). `cells(r)` → [{ kind, labels, column, place? }] for a row's values.
const PROVISIONAL = { estimate: 'provisional' };
const WINDOW = { '12 months ending with quarter': 'twelve-months', '12 month-ending': 'twelve-months', '3-month period': 'quarter' };
const windowOf = label => {
  const w = WINDOW[String(label).trim().toLowerCase()];
  if (!w) throw new Error(`nchs: no rate window "${label}"`);
  return { ...PROVISIONAL, rate_window: w };
};
// Mortality columns: the overall rate, each sex, ten age groups and each state ("Rate Age 1-4", "Rate 65-74", "Rate Age 85 plus").
function mortalityColumn(column) {
  if (column === 'Overall Rate') return {};
  if (column === 'Rate Sex Female') return { labels: { sex: 'women' } };
  if (column === 'Rate Sex Male') return { labels: { sex: 'men' } };
  const age = /^Rate (?:Age )?(\d+)(?:-(\d+)| plus)$/.exec(column);
  if (age) return { labels: { age: age[2] ? `${age[1]}-${age[2]}` : `${age[1]}-over` } };
  const state = /^Rate (.+)$/.exec(column);
  const abbr = state && stateByName.get(state[1].toLowerCase())?.abbr;
  if (!abbr) throw new Error(`nchs: no column "${column}"`);
  return { place: abbr };
}
TABLES.push(
  { id: '76vv-a7x8', title: 'NCHS - VSRR Quarterly provisional estimates for selected birth indicators', layout: 'vsrr', frequency: 'quarterly',
    abstract: [80, 84, 86, 87],
    cells: r => {
      const labels = { ...raceOf(r['Race Ethnicity Category']), ...PROVISIONAL, rate_window: 'twelve-months' };
      const sub = r['Topic Subgroup'].trim();
      if (sub === 'General Fertility Rates') return [{ kind: 'fertility', labels, column: 'Rate' }];
      if (/Birth Rates$/.test(sub) && /years$/.test(r.Indicator)) return [{ kind: 'birthRate', labels: { ...labels, age: ageOf(r.Indicator) }, column: 'Rate' }];
      const characteristic = BIRTH_INDICATORS[r.Indicator.trim().toLowerCase()];
      if (!characteristic) throw new Error(`nchs: 76vv-a7x8: no indicator "${r.Indicator}"`);
      return [{ kind: 'share', labels: { ...labels, birth_characteristic: characteristic }, column: 'Rate' }];
    } },
  { id: '489q-934x', title: 'NCHS - VSRR Quarterly provisional estimates for selected indicators of mortality', layout: 'vsrr', frequency: 'quarterly',
    abstract: [113, 117, 120, 122, 123],
    cells: r => {
      const cause = causeOf(r['Cause of Death']);
      const base = { ...cause, ...(cause.cause_of_death === 'falls' ? { age: '65-over' } : {}), ...windowOf(r['Time Period']) };
      const kind = { 'age-adjusted': 'ageAdjusted', crude: 'deathRate' }[r['Rate Type'].trim().toLowerCase()];
      if (!kind) throw new Error(`nchs: 489q-934x: no rate type "${r['Rate Type']}"`);
      return Object.keys(r).filter(c => /^(Overall Rate|Rate )/.test(c) && c !== 'Rate Type').map(column => {
        const c = mortalityColumn(column);
        return { kind, labels: { ...base, ...c.labels }, place: c.place ?? null, column };
      });
    } },
  { id: 'jqwm-z2g9', title: 'NCHS - VSRR Quarterly provisional estimates for infant mortality', layout: 'vsrr', frequency: 'quarterly',
    abstract: [114, 115],
    cells: r => {
      const labels = windowOf(r['Time Period']);
      const indicator = r.Indicator.trim();
      const period = { 'Infant mortality': {}, 'Neonatal mortality': { infant_period: 'neonatal' }, 'Postneonatal mortality': { infant_period: 'postneonatal' } }[indicator];
      if (period) return [{ kind: 'infant', labels: { ...labels, ...period }, column: 'Rate' }];
      return [{ kind: 'infantCause', labels: { ...labels, ...causeOf(indicator) }, column: 'Rate' }];
    } },
);

// The life tables: the National Vital Statistics Reports' folders, by the year they are for. Each workbook is one
// group's table; its title says which ("Life table for non-Hispanic Black males: United States, 2019").
const NVSR = 'https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Publications/NVSR/';
const US_LIFE_TABLES = { '69-12': 2018, '70-19': 2019, '71-01': 2020, '72-12': 2021, '74-02': 2022, '74-06': 2023, '75-05': 2024 };
const STATE_LIFE_TABLES = { '70-01': 2018, '70-18': 2019, '71-02': 2020, '73-07': 2021, '74-12': 2022 };
const LIFE_AGES = [0, 1, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 5)];
for (const [folder, year] of [...Object.entries(US_LIFE_TABLES), ...Object.entries(STATE_LIFE_TABLES)]) {
  const dir = mirrorFile(`${NVSR}${folder}/`);
  if (!fs.existsSync(dir)) continue;
  const state = folder in STATE_LIFE_TABLES;
  for (const file of fs.readdirSync(dir).filter(f => /\.xlsx$/.test(f)).sort()) {
    // State workbooks: total, males, females (the fourth holds standard errors).
    if (state && !/^[A-Z]{2}[123]\.xlsx$|-(1-Total|2-Male|3-Female)\.xlsx$/.test(file)) continue;
    TABLES.push({ id: `nvsr-${folder}-${file.replace(/\.xlsx$/, '')}`, nvsr: `${folder}/${file}`, layout: 'life-table', year, state,
      abstract: state ? [108] : [105, 106], title: `National Vital Statistics Reports, ${state ? 'state' : 'U.S.'} life tables for ${year} (${folder.replace(/[-_]/, ', no. ')}), ${file.replace(/\.xlsx$/, '')}` });
  }
}

// ---------------------------------------------------------------------------
// Health, United States's layouts. Cells: "- - -" not available, "…" not applicable, "*" unreliable (not shown);
// footnote marks are "\\1" after a label or year.

const SYMBOL = /^(- - -|…|\*)$/;
const husText = c => String(c ?? '').replace(/\\[\d–,\\]+/g, '').replace(/\s+/g, ' ').trim();
const husValue = c => {
  const t = String(c ?? '').trim();
  return /^-?\d+(\.\d+)?(e-?\d+)?$/i.test(t) ? String(Number(Number(t).toPrecision(12))) : null;
};
const husStop = label => /^(- - -|NOTES:|SOURCE:|\.\.\.|…)/.test(label);

/** Years across: [{ block, path, label, values: Map(year → value), single }] for each row and run of year columns. */
function readHusAcross({ rows, indents }) {
  const head = rows.findIndex(r => r.slice(1).some(c => /^(19|20)\d{2}/.test(husText(c))));
  const years = rows[head].map((c, j) => (j > 0 && /^(19|20)\d{2}/.test(husText(c)) ? { year: husText(c).slice(0, 4), single: /single race/i.test(c) } : null));
  const out = [];
  let block = null;
  const stack = [];
  for (let i = head + 1; i < rows.length; i++) {
    const r = rows[i];
    const label = husText(r[0]);
    if (husStop(label)) break;
    const cells = r.slice(1).map(c => String(c ?? '').trim());
    if (!cells.some(c => husValue(c) !== null || SYMBOL.test(c))) {
      if (label) { block = label; stack.length = 0; }
      continue;
    }
    const depth = indents[i] ?? 0;
    stack.length = depth;
    stack[depth] = label;
    for (const single of [false, true]) {
      const values = new Map();
      r.forEach((c, j) => { const v = husValue(c); if (years[j] && years[j].single === single && v !== null && !values.has(years[j].year)) values.set(years[j].year, v); });
      if (values.size) out.push({ block, path: stack.filter(Boolean), label, values, single });
    }
  }
  return out;
}

/** Years down: [{ block, column: heading path, single, values: Map(year → value) }] per block and column ("2018 (single race)" rows apart). */
function readHusDown({ rows }) {
  const out = new Map();
  let columns = [];
  let block = null;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const label = husText(r[0]);
    if (i > 0 && husStop(label)) break;
    if (/^(specified age and year|race and year)$/i.test(label)) {
      // Heading rows: this one and the next (whose first cell is empty); an upper heading spans right.
      const upper = r.map(husText);
      const lower = (husText(rows[i + 1]?.[0]) === '' ? rows[i + 1] : []).map(husText);
      columns = upper.map((_, j) => {
        if (j === 0) return null;
        let k = j;
        while (k > 1 && !upper[k]) k--;
        return [upper[k], lower[j]].filter(Boolean);
      });
      if (lower.length) i++;
      continue;
    }
    const m = /^((?:19|20)\d{2})( \(single race\))?$/.exec(label);
    if (!m) { if (label) block = label; continue; }
    const [, year, single] = m;
    r.forEach((c, j) => {
      const v = husValue(c);
      if (!columns[j]?.length || v === null) return;
      const key = JSON.stringify([block, columns[j], Boolean(single)]);
      if (!out.has(key)) out.set(key, { block, column: columns[j], single: Boolean(single), values: new Map() });
      if (!out.get(key).values.has(year)) out.get(key).values.set(year, v);
    });
  }
  return [...out.values()];
}

/** A published number ("3,791,712", "13.0"); null where nothing is printed. */
const number = cell => {
  const t = String(cell ?? '').replace(/,/g, '').trim();
  return /^-?\d+(\.\d+)?$/.test(t) ? t : null;
};

/** One table's cells: Map(slug → { kind, labels, place, national, column, values: Map(year → value) }). */
function tableCells(t, rows) {
  if (t.layout === 'life-table') return lifeCells(t, rows);
  if (t.layout === 'md-national' || t.layout === 'md-state') return marriageCells(t, rows);
  if (t.layout === 'hus-lcod') return lcodCells(t, rows);
  if (t.layout === 'vsrr') return vsrrCells(t, rows);
  if (t.layout) return husCells(t, rows);
  const cells = new Map();
  for (const r of rows) {
    const labels = t.rows(r);
    if (!labels) continue;
    let place = null;
    if (t.state) {
      const name = r[t.state].trim();
      if (!/^(United States|Total U.S.)$/.test(name)) {
        place = stateByName.get(name.toLowerCase())?.abbr;
        if (!place) throw new Error(`nchs: ${t.id}: no state "${name}"`);
      }
    }
    const year = r.Year.trim();
    for (const [column, kind] of Object.entries(t.values)) {
      const v = number(r[column]);
      if (v === null) continue;
      const national = slugOf(KINDS[kind].prefix, labels);
      const slug = place ? `${national}--${place}` : national;
      if (!cells.has(slug)) cells.set(slug, { kind, labels, place, national, column, values: new Map() });
      const c = cells.get(slug);
      if (!c.values.has(year)) c.values.set(year, v);
    }
  }
  return cells;
}

/** The marriage and divorce tables' cells. Rates have one decimal as printed (the workbooks carry float noise). */
function marriageCells(t, { rows }) {
  const cells = new Map();
  const add = (kind, place, year, value, column) => {
    const national = slugOf(KINDS[kind].prefix, {});
    const slug = place ? `${national}--${place}` : national;
    if (!cells.has(slug)) cells.set(slug, { kind, labels: {}, place, national, column, values: new Map() });
    cells.get(slug).values.set(year, value);
  };
  const rate = v => (number(v) === null ? null : Number(v).toFixed(1));
  if (t.layout === 'md-national') {
    let kinds = null;
    for (const r of rows) {
      const first = String(r[0] ?? '').trim();
      if (first === 'Year') { kinds = /divorce/i.test(r[1]) ? ['divorces', 'divorceRate'] : ['marriages', 'marriageRate']; continue; }
      const year = /^((?:19|20)\d{2})\d?$/.exec(first);
      if (!kinds || !year) continue;
      const count = number(r[1]);
      if (count !== null) add(kinds[0], null, year[1], String(Number(count)), 'count');
      if (rate(r[3]) !== null) add(kinds[1], null, year[1], rate(r[3]), 'rate per 1,000 total population');
    }
    return cells;
  }
  const head = rows.findIndex(r => r.slice(1).filter(c => /^(19|20)\d{2}$/.test(String(c).trim())).length > 3);
  const years = rows[head].map(c => (/^(19|20)\d{2}$/.test(String(c).trim()) ? String(c).trim() : null));
  for (const r of rows.slice(head + 1)) {
    const name = String(r[0] ?? '').replace(/\s+\d+$/, '').trim(); // "California 1": a footnote mark
    if (!name) continue;
    if (/^(---|note|source)/i.test(name)) break;
    const place = stateByName.get(name.toLowerCase())?.abbr;
    if (!place) throw new Error(`nchs: ${t.id}: no state "${name}"`);
    r.forEach((v, j) => { if (years[j] && rate(v) !== null) add(t.kind, place, years[j], rate(v), 'rate per 1,000 total population'); });
  }
  return cells;
}

/** A leading-causes table's cells: deaths by block and cause, in each year printed (two pairs of columns). */
function lcodCells(t, { rows }) {
  const cells = new Map();
  const head = rows.findIndex(r => r.slice(1).some(c => /^(19|20)\d{2}$/.test(husText(c))));
  const years = rows[head].map((c, j) => (/^(19|20)\d{2}$/.test(husText(c)) ? { year: husText(c), cause: j, deaths: j + 1 } : null)).filter(Boolean);
  let block = null;
  for (let i = head + 2; i < rows.length; i++) {
    const r = rows[i];
    const first = husText(r[0]);
    if (husStop(first) || /^\\\d/.test(String(r[0] ?? '').trim())) break; // the footnotes, "\\1Starting with 1999 …"
    if (first && first !== 'Rank' && !/^\d+$/.test(first)) { block = t.block(first); continue; }
    if (!first) continue;
    for (const { year, cause, deaths } of years) {
      const label = husText(r[cause]);
      const v = number(r[deaths]);
      if (!label || SYMBOL.test(label) || v === null) continue;
      const labels = { ...block, ...(first === 'Rank' ? {} : causeOf(label)) };
      if (first === 'Rank' && !/^all causes$/i.test(label)) throw new Error(`nchs: ${t.id}: row ${i} is not all causes`);
      const slug = slugOf(KINDS.deaths.prefix, labels);
      if (!cells.has(slug)) cells.set(slug, { kind: 'deaths', labels, place: null, national: slug, column: `${JSON.stringify(husText(rows[i - (first === 'Rank' ? 1 : Number(first) + 1)]?.[0]))}: ${label}`, values: new Map() });
      const c = cells.get(slug);
      if (c.values.has(year) && c.values.get(year) !== v) throw new Error(`nchs: ${t.id}: ${slug} printed twice for ${year}`);
      c.values.set(year, v);
    }
  }
  return cells;
}

/** A provisional table's cells, by quarter ("2025 Q3" → 2025-07-01, the convention for quarterly series). */
function vsrrCells(t, rows) {
  const cells = new Map();
  for (const r of rows) {
    const q = /^(\d{4}) Q([1-4])$/.exec(r['Year and Quarter'].trim());
    if (!q) throw new Error(`nchs: ${t.id}: no quarter "${r['Year and Quarter']}"`);
    const date = `${q[1]}-${String((q[2] - 1) * 3 + 1).padStart(2, '0')}-01`;
    for (const { kind, labels, column, place = null } of t.cells(r)) {
      const v = number(r[column]);
      if (v === null) continue;
      const national = slugOf(KINDS[kind].prefix, labels);
      const slug = place ? `${national}--${place}` : national;
      if (!cells.has(slug)) cells.set(slug, { kind, labels, place, national, column, values: new Map() });
      const c = cells.get(slug);
      // Teen ages are printed under both Teen and Age-specific Birth Rates, alike; a different second value is refused.
      if (c.values.has(date) && c.values.get(date) !== v) throw new Error(`nchs: ${t.id}: ${slug} printed twice for ${date}, differently`);
      c.values.set(date, v);
    }
  }
  return cells;
}

// A year printed twice (bridged race, then single race: 2018) is a separate series for a race, one race alone;
// for everyone else the first printing wins.
const single = (cell, isSingle) => (isSingle && cell?.labels.race ? { ...cell, labels: { ...cell.labels, race_scope: 'alone' } } : cell);

// A life table's group, from its title: "the total population", "males", "the Hispanic population", "non-Hispanic
// White females", "American Indian and Alaska Native, non-Hispanic males". These editions count one race alone.
function lifeGroup(group) {
  let l = group.toLowerCase().replace(/^the /, '').replace(/ population$/, '').trim();
  const labels = {};
  if (/\bfemales$/.test(l)) labels.sex = 'women';
  else if (/\bmales$/.test(l)) labels.sex = 'men';
  l = l.replace(/\s*\b(fe)?males$/, '').trim();
  if (l === 'total' || l === '') return labels;
  if (/non-hispanic/.test(l)) { labels.hispanic_origin = 'not-hispanic'; l = l.replace(/,? ?non-hispanic,? ?/, ' ').trim(); }
  if (l === 'hispanic') return { ...labels, hispanic_origin: 'hispanic' };
  const race = [['white', 'white'], ['black', 'black'], ['american indian (and|or) alaska native', 'american-indian'], ['asian', 'asian']].find(([re]) => new RegExp(`^${re}$`).test(l));
  if (!race) throw new Error(`nchs: no life table group "${group}"`);
  return { ...labels, race: race[1], race_scope: 'alone' };
}

/** A life table's cells: life expectancy and survivors at the Abstract's ages (a state's: life expectancy at birth). */
function lifeCells(t, { rows }) {
  const cells = new Map();
  const title = /Life table for (.*): (.*), (\d{4})/.exec(String(rows[0][0]).split('\n')[0]);
  if (!title) throw new Error(`nchs: ${t.id}: not a life table`);
  const labels = lifeGroup(title[1]);
  let place = null;
  if (t.state) {
    place = stateByName.get(title[2].toLowerCase())?.abbr;
    if (!place) throw new Error(`nchs: ${t.id}: no state "${title[2]}"`);
  }
  const codes = rows.find(r => r.includes('lx') && r.includes('ex'));
  const [lx, ex] = [codes.indexOf('lx'), codes.indexOf('ex')];
  const add = (kind, own, value, column) => {
    const national = slugOf(KINDS[kind].prefix, own);
    const slug = place ? `${national}--${place}` : national;
    cells.set(slug, { kind, labels: own, place, national, column, values: new Map([[title[3], value]]) });
  };
  for (const r of rows) {
    const m = /^(\d+)(?:\s*[-–‒—]\s*\d+|\s+and (?:over|older))$/.exec(String(r[0]).trim());
    if (!m || !LIFE_AGES.includes(Number(m[1]))) continue;
    const age = Number(m[1]);
    if (t.state && age > 0) continue;
    const own = { ...labels, ...(age ? { life_age: `at-${age}` } : {}) };
    add('life', own, Number(r[ex]).toFixed(1), `age ${r[0]}, ex`);
    if (age > 0 && !t.state) add('survivors', own, String(Math.round(Number(r[lx]))), `age ${r[0]}, lx`);
  }
  return cells;
}

function husCells(t, sheet) {
  const cells = new Map();
  const add = (cell, values, column) => {
    if (!cell) return;
    const slug = slugOf(KINDS[cell.kind].prefix, cell.labels);
    if (!cells.has(slug)) cells.set(slug, { kind: cell.kind, labels: cell.labels, place: null, national: slug, column, values: new Map() });
    for (const [y, v] of values) if (!cells.get(slug).values.has(y)) cells.get(slug).values.set(y, v);
  };
  if (t.layout === 'hus-down') {
    for (const c of readHusDown(sheet)) add(single(t.cell(c), c.single), c.values, `${c.block}: ${c.column.join(', ')}${c.single ? ' (single race)' : ''}`);
    return cells;
  }
  for (const r of readHusAcross(sheet)) add(single(t.cell(r), r.single), r.values, `${r.block}: ${r.path.join(' / ')}${r.single ? ' (single race)' : ''}`);
  return cells;
}

/**
 * The series of every table (for build-nchs-series.js), given `rowsOf(url)` → CSV rows as objects:
 * [{ slug, source: 'nchs', url, parts: [{ table, column, labels, place }], labels, name, unit, frequency, description, measure?, place? }].
 */
export function buildNchsSeries(rowsOf) {
  const bySlug = new Map();
  const bad = [];
  for (const t of TABLES) {
    for (const [slug, c] of tableCells(t, rowsOf(urlOf(t)))) {
      if (!bySlug.has(slug)) {
        const kind = KINDS[c.kind];
        // Provisional estimates say so first; the quarter's own rates (not the 12 months to it) also say Quarterly.
        const national = c.labels.estimate === 'provisional'
          ? `Provisional ${c.labels.rate_window === 'quarter' ? 'Quarterly ' : ''}${kind.name(c.labels)}` : kind.name(c.labels);
        const state = c.place && [...stateByName.values()].find(s => s.abbr === c.place);
        // A name that would pass the limit with “District of Columbia” says “DC”.
        const name = !state ? national : `${national}, ${state.name}`.length > MAX_NAME && state.abbr.toUpperCase() === 'DC' ? `${national}, DC` : `${national}, ${state.name}`;
        if (!state) for (const p of nameProblems(name)) bad.push(`${slug}: “${name}” ${p}`);
        const what = kind.what(c.labels);
        bySlug.set(slug, {
          slug, source: 'nchs', url: urlOf(t), frequency: t.frequency ?? 'annual', category: 'population', unit: kind.unit, name,
          ...(state ? { measure: c.national, place: c.place } : { labels: { measure: kind.measure, form: kind.form ?? (kind.unit === 'births' || kind.unit === 'deaths' ? 'level' : kind.unit === 'life-years' ? 'average' : 'per-population'), ...c.labels } }),
          what: `${what[0].toUpperCase()}${what.slice(1)}${state ? `, ${state.name}` : ''}`, parts: [], years: new Map(),
        });
      }
      const s = bySlug.get(slug);
      s.parts.push({ table: t.id, column: c.column, labels: c.labels, place: c.place });
      for (const y of c.values.keys()) if (!s.years.has(y)) s.years.set(y, t.id);
    }
  }
  if (bad.length) throw new Error(`nchs: names that break the rules:\n${bad.join('\n')}`);
  const built = [...bySlug.values()].map(({ years, parts, what, ...s }) => {
    const spans = [];
    for (const [y, id] of [...years].sort(([a], [b]) => a.localeCompare(b))) {
      if (spans.at(-1)?.id === id) spans.at(-1).to = y;
      else spans.push({ id, from: y, to: y });
    }
    const used = [...new Set(spans.map(sp => sp.id))];
    const kept = parts.filter(p => used.includes(p.table));
    const from = used.length > 1 ? ` Years from each table: ${spans.map(sp => `${sp.from}${sp.to !== sp.from ? `–${sp.to}` : ''} ${TABLES.find(t => t.id === sp.id).title.replace(/^NCHS - /, '')}`).join('; ')}.` : '';
    return {
      ...s, url: urlOf(TABLES.find(t => t.id === kept[0].table)), parts: kept, abstract: [...new Set(kept.flatMap(p => TABLES.find(t => t.id === p.table).abstract))],
      source_id: kept.map(p => `${p.table}: ${p.column}${Object.keys(p.labels).length ? ` (${Object.values(p.labels).join(', ')})` : ''}${p.place ? ` [${p.place}]` : ''}`).join('; '),
      description: `${what}, ${periodWords(TABLES.find(t => t.id === used[0]), kept[0].labels)}, as NCHS prints it (National Vital Statistics System): ${used.map(id => `“${TABLES.find(t => t.id === id).title.replace(/^NCHS - /, '')}”${whereFrom(TABLES.find(t => t.id === id))}`).join(', ')}.${from}${TABLES.find(t => t.id === used[0]).note ?? ''}${TABLES.find(t => t.id === used[0]).layout === 'vsrr' ? ' Provisional: NCHS revises these estimates each quarter until its final data, which are loaded as separate series.' : ''}`,
    };
  });
  // (source, source_id, frequency) is unique in the database. One column can give two series (a count and a rate in
  // the marriage workbook; the age-adjusted and the crude rate in the provisional mortality table), so those say
  // which series they are, by their own slug; every other source_id stays as it was.
  const taken = Object.groupBy(built, s => `${s.source_id}|${s.frequency}`);
  for (const group of Object.values(taken)) if (group.length > 1) for (const s of group) s.source_id = `${s.source_id} => ${s.slug}`;
  return built;
}

/** Where a table was read from, after its title. */
const whereFrom = t => (t.hus ? '' : t.nvsr ? ' (ftp.cdc.gov)' : t.url ? ' (www.cdc.gov, the Internet Archive’s capture)' : ' (data.cdc.gov)');

/** How a table's values are dated, in words. */
function periodWords(t, labels) {
  if (t.layout !== 'vsrr') return 'by calendar year';
  const when = labels.rate_window === 'quarter' ? 'for each quarter alone, at an annual rate' : 'for the 12 months ending with each quarter';
  return `${when} (dated at the quarter’s first day)`;
}

/** One series' observations, given `rowsOf(url)`; each year from the first table listed that prints it. */
export function readNchsSeries(s, rowsOf) {
  const byYear = new Map();
  for (const part of s.parts) {
    const t = TABLES.find(x => x.id === part.table);
    if (!t) throw new Error(`${s.slug}: no table ${part.table}`);
    const c = tableCells(t, rowsOf(urlOf(t))).get(s.slug);
    if (!c) throw new Error(`${s.slug}: nothing in ${t.id}`);
    for (const [y, v] of c.values) if (!byYear.has(y)) byYear.set(y, v);
  }
  const observations = [...byYear].sort(([a], [b]) => a.localeCompare(b)).map(([y, v]) => [y.length === 4 ? `${y}-01-01` : y, v]);
  return { description: s.description, observations, skipped: 0 };
}

/** The tables and columns a series is read from, for its publisher's title. */
export const nchsTitle = s => s.parts.map(p => `${TABLES.find(t => t.id === p.table).title}: ${p.column}`).join('; ');
