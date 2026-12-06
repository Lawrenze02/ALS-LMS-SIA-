'use strict';

/**
 * Seeds LOCAL DEMO data: demo accounts, two courses, lessons, quizzes and a
 * little learner progress.
 *
 *   npm run seed            add demo accounts and subject modules without clearing data
 *   npm run seed -- --reset delete ALL data in the database first
 *
 * Demo passwords come from SEED_*_PASSWORD environment variables, or fall back
 * to the local-only default below. Refuses to run with NODE_ENV=production.
 */

require('dotenv').config();

const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const Progress = require('../models/Progress');
const Enrollment = require('../models/Enrollment');
const Announcement = require('../models/Announcement');
const Material = require('../models/Material');
const Assignment = require('../models/Assignment');
const Submission = require('../models/Submission');
const CommunityLearningCenter = require('../models/CommunityLearningCenter');
const { scoreAttempt } = require('../utils/scoring');
const {
  GRADE_LEVELS,
  SUBJECTS_BY_GRADE,
  SHS_STRAND_VALUES,
  getSubjectsForGradeAndStrand,
  getSubjectMetadata,
  CORE_SUBJECTS,
  APPLIED_SUBJECTS,
  TVL_SUBJECTS,
} = require('../utils/subjects');

// Local-only default. Never use for real accounts.
const DEFAULT_DEMO_PASSWORD = 'DemoPass123';

const DOMAIN = 'demo.learnhub.test';
const TEACHER_KEYS = Object.freeze([
  'teacher', 'teacher2', 'teacher3', 'teacher4', 'teacher5', 'teacher6', 'teacher7', 'teacher8', 'teacher9',
]);
const SAMPLE_LEARNER_FIRST_NAMES = Object.freeze([
  'Ariana', 'Bea', 'Camille', 'Daniel', 'Ella', 'Francis', 'Gabriel', 'Hannah', 'Isaiah', 'Jasmine',
  'Kai', 'Lara', 'Miguel', 'Naomi', 'Oliver', 'Paolo', 'Quinn', 'Rafael', 'Sofia', 'Tomas',
]);
const SAMPLE_LEARNER_LAST_NAMES = Object.freeze(['Santos', 'Reyes', 'Cruz', 'Garcia', 'Mendoza', 'Bautista']);

function sampleLearnerName(index) {
  const shuffledIndex = (index * 37 + 13) % 120;
  return `${SAMPLE_LEARNER_FIRST_NAMES[shuffledIndex % SAMPLE_LEARNER_FIRST_NAMES.length]} ${SAMPLE_LEARNER_LAST_NAMES[Math.floor(shuffledIndex / SAMPLE_LEARNER_FIRST_NAMES.length)]}`;
}

function demoUsers() {
  const pw = (name) => process.env[name] || DEFAULT_DEMO_PASSWORD;
  const examples = [
    { key: 'admin', name: 'Demo Administrator', email: `admin@${DOMAIN}`, role: 'admin', password: pw('SEED_ADMIN_PASSWORD') },
    { key: 'teacher', name: 'Maria Santos', email: `teacher@${DOMAIN}`, role: 'teacher', teachingLevel: 'senior-high', password: pw('SEED_TEACHER_PASSWORD') },
    { key: 'teacher2', name: 'Jose Reyes', email: `teacher2@${DOMAIN}`, role: 'teacher', teachingLevel: 'senior-high', password: pw('SEED_TEACHER_PASSWORD') },
    { key: 'teacher3', name: 'Ana Cruz', email: `teacher3@${DOMAIN}`, role: 'teacher', teachingLevel: 'senior-high', password: pw('SEED_TEACHER_PASSWORD') },
    { key: 'teacher4', name: 'Lourdes Dela Cruz', email: `teacher4@${DOMAIN}`, role: 'teacher', teachingLevel: 'junior-high', password: pw('SEED_TEACHER_PASSWORD') },
    { key: 'teacher5', name: 'Ramon Garcia', email: `teacher5@${DOMAIN}`, role: 'teacher', teachingLevel: 'junior-high', password: pw('SEED_TEACHER_PASSWORD') },
    { key: 'teacher6', name: 'Patricia Mendoza', email: `teacher6@${DOMAIN}`, role: 'teacher', teachingLevel: 'junior-high', password: pw('SEED_TEACHER_PASSWORD') },
    { key: 'teacher7', name: 'Emmanuel Bautista', email: `teacher7@${DOMAIN}`, role: 'teacher', teachingLevel: 'senior-high', password: pw('SEED_TEACHER_PASSWORD') },
    { key: 'teacher8', name: 'Teresa Villanueva', email: `teacher8@${DOMAIN}`, role: 'teacher', teachingLevel: 'senior-high', password: pw('SEED_TEACHER_PASSWORD') },
    { key: 'teacher9', name: 'Andres Flores', email: `teacher9@${DOMAIN}`, role: 'teacher', teachingLevel: 'senior-high', password: pw('SEED_TEACHER_PASSWORD') },
    { key: 'learner', name: 'Arianne Santos', email: `learner@${DOMAIN}`, role: 'learner', gradeLevel: 11, seniorHighStrand: 'STEM', password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher' },
    { key: 'learner2', name: 'Miguel Reyes', email: `learner2@${DOMAIN}`, role: 'learner', gradeLevel: 11, seniorHighStrand: 'STEM', password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher' },
    { key: 'learner3', name: 'Sofia Cruz', email: `learner3@${DOMAIN}`, role: 'learner', gradeLevel: 12, seniorHighStrand: 'STEM', password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher2' },
    { key: 'learner7', name: 'Gabriel Mendoza', email: `learner7@${DOMAIN}`, role: 'learner', gradeLevel: 7, password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher4' },
    { key: 'learner8', name: 'Hannah Garcia', email: `learner8@${DOMAIN}`, role: 'learner', gradeLevel: 8, password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher5' },
    { key: 'learner9', name: 'Daniel Bautista', email: `learner9@${DOMAIN}`, role: 'learner', gradeLevel: 9, password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher6' },
    { key: 'learner10', name: 'Naomi Villanueva', email: `learner10@${DOMAIN}`, role: 'learner', gradeLevel: 10, password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher4' },
    { key: 'learnerAbm', name: 'Rafael Torres', email: `learner-abm@${DOMAIN}`, role: 'learner', gradeLevel: 11, seniorHighStrand: 'ABM', password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher3' },
    { key: 'learnerHumss', name: 'Camille Ramos', email: `learner-humss@${DOMAIN}`, role: 'learner', gradeLevel: 11, seniorHighStrand: 'HUMSS', password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher7' },
    { key: 'learnerTvl', name: 'Francis Navarro', email: `learner-tvl@${DOMAIN}`, role: 'learner', gradeLevel: 11, seniorHighStrand: 'TVL', password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher8' },
    { key: 'learnerGas', name: 'Jasmine Flores', email: `learner-gas@${DOMAIN}`, role: 'learner', gradeLevel: 12, seniorHighStrand: 'GAS', password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher2' },
    { key: 'learnerArts', name: 'Kai Castillo', email: `learner-arts@${DOMAIN}`, role: 'learner', gradeLevel: 12, seniorHighStrand: 'ARTS_DESIGN', password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher8' },
    { key: 'learnerSports', name: 'Paolo Rivera', email: `learner-sports@${DOMAIN}`, role: 'learner', gradeLevel: 12, seniorHighStrand: 'SPORTS', password: pw('SEED_LEARNER_PASSWORD'), teacher: 'teacher9' },
  ];
  const sampleStrands = ['STEM', 'ABM', 'HUMSS', 'TVL', 'GAS', 'ARTS_DESIGN', 'SPORTS'];
  const juniorHighTeachers = ['teacher4', 'teacher5', 'teacher6'];
  const seniorHighTeachers = ['teacher', 'teacher2', 'teacher3', 'teacher7', 'teacher8', 'teacher9'];
  const sampleLearners = Array.from({ length: 120 }, (_, index) => {
    const number = String(index + 1).padStart(3, '0');
    const gradeLevel = GRADE_LEVELS[index % GRADE_LEVELS.length];
    return {
      key: `sampleLearner${number}`,
      name: sampleLearnerName(index),
      email: `student${number}@${DOMAIN}`,
      role: 'learner',
      gradeLevel,
      seniorHighStrand: gradeLevel >= 11 ? sampleStrands[Math.floor(index / GRADE_LEVELS.length) % sampleStrands.length] : '',
      password: pw('SEED_LEARNER_PASSWORD'),
      teacher: (gradeLevel >= 11 ? seniorHighTeachers : juniorHighTeachers)[index % (gradeLevel >= 11 ? seniorHighTeachers : juniorHighTeachers).length],
    };
  });
  return [...examples, ...sampleLearners];
}

const q = (prompt, choices, correctIndex) => ({ prompt, choices, correctIndex });

const SUBJECT_DESCRIPTIONS = Object.freeze({
  Mathematics: 'Build number, algebra, geometry, measurement and problem-solving skills for school, work and daily life.',
  Filipino: 'Palakasin ang pagbasa, pagsulat, pakikinig at pagsasalita sa wikang Filipino gamit ang mga tekstong may kaugnayan sa pamayanan.',
  English: 'Develop reading, writing, listening and speaking skills through texts, discussions and practical communication tasks.',
  'Araling Panlipunan': 'Explore Philippine history, geography, society, government and civic responsibility through local and national contexts.',
  MAPEH: 'Study music and arts, physical activity, health and wellness as part of a balanced and active lifestyle.',
  TLE: 'Practice useful technical and livelihood skills through planning, safe hands-on work and simple projects.',
  Science: 'Investigate living systems, matter, Earth and physical phenomena through observation, inquiry and experiments.',
  'Values Education': 'Develop self-awareness, respectful relationships, integrity and responsible decision-making.',
  'Oral Communication in Context': 'Improve public speaking, group discussion, interview and audience-focused communication.',
  'Reading and Writing Skills': 'Analyze academic texts and compose clear, organized and evidence-based writing.',
  'Komunikasyon at Pananaliksik sa Wika at Kulturang Pilipino': 'Unawain ang Filipino sa pamamagitan ng komunikasyon, pananaliksik at paggalang sa kulturang Pilipino.',
  "Pagbasa at Pagsusuri ng Iba't Ibang Teksto Tungo sa Pananaliksik": 'Sanayin ang kritikal na pagbasa at pagsusuri ng iba’t ibang teksto para sa pananaliksik.',
  '21st Century Literature from the Philippines and the World': 'Read and interpret contemporary Philippine and world literature using cultural and personal perspectives.',
  'Contemporary Philippine Arts from the Regions': 'Explore visual, performing and literary arts created across Philippine regions.',
  'Media and Information Literacy': 'Evaluate media messages, use information responsibly and create ethical digital content.',
  'General Mathematics': 'Apply functions, business mathematics, probability and logical reasoning to practical situations.',
  'Statistics and Probability': 'Collect, interpret and present data; estimate probability; and make evidence-based decisions.',
  'Earth and Life Science': 'Understand Earth systems, organisms and the processes that support life and human society.',
  'Physical Science': 'Explore matter, motion, energy, electricity and forces through real-world applications.',
  'Personal Development': 'Strengthen self-knowledge, emotional well-being, relationships and responsible life choices.',
  'Understanding Culture, Society and Politics': 'Examine culture, institutions, social change and citizenship in Philippine society.',
  'Introduction to the Philosophy of the Human Person': 'Reflect on human experience, freedom, meaning and responsible relationships.',
  'Physical Education and Health': 'Build fitness, movement skills, safety awareness and lifelong health habits.',
  'Empowerment Technologies': 'Use productivity, collaboration and multimedia technologies effectively and safely.',
  'Entrepreneurship': 'Identify opportunities, develop a small business plan and understand market needs.',
  'Research in Daily Life 1': 'Develop research questions, review sources and practice a simple ethical research process.',
  'Research in Daily Life 2': 'Complete a community- or issue-based research project and present findings responsibly.',
  'Filipino sa Piling Larangan': 'Pagyamanin ang Filipino sa akademiko at propesyonal na larangan sa pamamagitan ng malinaw na pagsulat.',
  'English for Academic and Professional Purposes': 'Communicate clearly in academic papers, presentations and workplace contexts.',
  'Applied Economics': 'Analyze scarcity, markets, government policy and economic choices affecting households and communities.',
  'Business Math': 'Use fractions, percentages, interest, discounts, profit and loss for real business decisions.',
  'Organization and Management': 'Learn planning, leadership, staffing and control in organizations and small enterprises.',
  'Principles of Marketing': 'Understand customers, branding, pricing, promotion and value creation.',
  'Work Immersion': 'Prepare for, perform and reflect on supervised work in a real or simulated workplace.',
  'Bread and Pastry Production NC II': 'Practice safe food preparation, baking, pastry production and workplace competencies.',
  'Cookery NC II': 'Develop commercial cookery skills including mise en place, preparation, cooking and sanitation.',
  'Computer Systems Servicing NC II': 'Diagnose, assemble, configure, maintain and document computer systems and networks.',
  'Pre-Calculus': 'Model polynomial, rational, exponential and trigonometric relationships as preparation for calculus.',
  'Basic Calculus': 'Use limits, derivatives and integrals to describe change and accumulated quantities.',
  'General Biology 1': 'Study cells, biological molecules, energy transformations and the foundations of life.',
  'General Biology 2': 'Investigate biological systems, inheritance, evolution and interactions among organisms.',
  'General Physics 1': 'Use measurement, vectors, motion and forces to explain physical events.',
  'General Physics 2': 'Explore electricity, magnetism, waves and modern physics through models and evidence.',
  'General Chemistry 1': 'Explain matter, atomic structure, bonding and chemical change using particle models.',
  'General Chemistry 2': 'Apply chemical principles to solutions, reaction rates, equilibrium and energy.',
  'Business Finance': 'Plan and interpret cash flows, financing choices, risk and financial performance.',
  'Fundamentals of Accountancy, Business and Management 1': 'Record and classify transactions using the accounting cycle and basic financial statements.',
  'Fundamentals of Accountancy, Business and Management 2': 'Interpret financial reports and use accounting information for business decisions.',
  'Business Enterprise Simulation': 'Operate a simulated enterprise by coordinating records, customer service and business decisions.',
  'Creative Writing / Malikhaing Pagsulat': 'Develop original literary work through observation, craft choices, drafting and revision.',
  'Creative Nonfiction': 'Build fact-based narratives using accurate reporting, scene, reflection and ethical representation.',
  'Disciplines and Ideas in the Social Sciences': 'Compare social-science perspectives for explaining people, institutions and social change.',
  'Disciplines and Ideas in the Applied Social Sciences': 'Use applied social-science approaches to understand needs and support communities.',
  'Community Engagement, Solidarity, and Citizenship': 'Plan inclusive community action grounded in listening, participation and shared responsibility.',
  'Humanities 1': 'Interpret human experience through forms, ideas and works from the humanities.',
  'Humanities 2': 'Compare artistic and humanistic perspectives across contexts and lived experience.',
  'Social Science 1': 'Use social-science concepts to examine people, groups and institutions.',
  'Social Science 2': 'Connect social-science evidence with contemporary issues and responsible civic choices.',
  'Creative Industries I: Arts and Design Appreciation and Production': 'Analyze art and design choices, then plan and produce an original creative output.',
  'Creative Industries II: Performing Arts': 'Develop a performance through interpretation, rehearsal, collaboration and reflection.',
  'Sports Officiating and Activity Management': 'Apply rules, fair officiating, safety checks and event-management procedures.',
  'Fitness, Sports and Recreation Leadership': 'Lead safe, inclusive physical activities and adapt them to participant needs.',
  'Coaching and Officiating': 'Use communication, observation, rules and feedback to support fair sports participation.',
});

const SUBJECT_MODULE_TOPICS = Object.freeze({
  Mathematics: ['Number sense, integers and rational numbers', 'Ratios, rates and proportional reasoning', 'Algebra, geometry and data in everyday problems'],
  Filipino: ['Pag-unawa sa tekstong pasalita at pasulat', 'Wastong gamit ng wika at organisasyon ng ideya', 'Pagsulat ng tekstong may kaugnayan sa pamayanan'],
  English: ['Reading for meaning and evidence', 'Grammar, vocabulary and clear sentences', 'Writing an organized paragraph and revising it'],
  'Araling Panlipunan': ['Lokasyon, kapaligiran at pamayanan sa Pilipinas', 'Pagsusuri ng sanggunian at pangyayaring pangkasaysayan', 'Pamahalaan, karapatan at pakikilahok ng mamamayan'],
  MAPEH: ['Paglikha at pagpapahalaga sa musika at sining', 'Kasanayang panggalaw at ligtas na ehersisyo', 'Kalusugan, nutrisyon at pangangalaga sa sarili'],
  TLE: ['Kaligtasan sa paggawa at wastong paggamit ng kagamitan', 'Pagpaplano at pagsunod sa proseso ng isang gawain', 'Pagbuo ng simpleng produktong may kalidad at halaga'],
  Science: ['Pagtatanong, pagmamasid at patas na pagsisiyasat', 'Matter, energy and interactions in living systems', 'Earth systems, resources and environmental decisions'],
  'Values Education': ['Pagkilala sa sarili at paghubog ng pagpapahalaga', 'Empatiya, ugnayan at mapanagutang pakikipag-usap', 'Etikal na pagpapasya at pananagutan sa pamayanan'],
  'Oral Communication in Context': ['Communication process, audience and purpose', 'Listening, discussion and speech organization', 'Delivering and evaluating an informative speech'],
  'Reading and Writing Skills': ['Academic reading strategies and source evaluation', 'Paragraph development, cohesion and evidence', 'Writing, revising and editing an academic text'],
  'Komunikasyon at Pananaliksik sa Wika at Kulturang Pilipino': ['Wika, komunikasyon at kontekstong panlipunan', 'Pagbabago at pagkakaiba-iba ng wikang Filipino', 'Pagbuo ng tanong at payak na pananaliksik sa wika'],
  "Pagbasa at Pagsusuri ng Iba't Ibang Teksto Tungo sa Pananaliksik": ['Layunin, estruktura at uri ng teksto', 'Pagsusuri ng argumento, ebidensiya at pananaw', 'Pagbuo ng sintesis at tanong sa pananaliksik'],
  '21st Century Literature from the Philippines and the World': ['Panitikan, konteksto at tinig ng may-akda', 'Imahe, simbolismo at pananaw sa akda', 'Paghahambing ng tekstong Pilipino at pandaigdig'],
  'Contemporary Philippine Arts from the Regions': ['Sining, materyales at kontekstong panrehiyon', 'Pagbasa sa elemento at mensahe ng likhang-sining', 'Pagbuo at pagpapaliwanag ng sariling likha'],
  'Media and Information Literacy': ['Media messages, purpose and representation', 'Finding, checking and citing reliable information', 'Creating and sharing ethical digital content'],
  'General Mathematics': ['Functions, relations and mathematical models', 'Financial mathematics and quantitative decisions', 'Logic, counting and probability in real situations'],
  'Statistics and Probability': ['Planning data collection and describing distributions', 'Probability models and expected outcomes', 'Interpreting evidence and communicating uncertainty'],
  'Earth and Life Science': ['Earth materials, systems and geologic processes', 'Cells, biodiversity and the organization of life', 'Ecosystems, change and environmental stewardship'],
  'Physical Science': ['Matter, atomic models and chemical properties', 'Motion, forces and energy transformations', 'Waves, electricity and useful technologies'],
  'Personal Development': ['Self-concept, strengths and personal goals', 'Emotions, relationships and healthy boundaries', 'Decision-making, resilience and a personal action plan'],
  'Understanding Culture, Society and Politics': ['Culture, socialization and identity', 'Institutions, power and social change', 'Citizenship, participation and Philippine social issues'],
  'Introduction to the Philosophy of the Human Person': ['Wonder, experience and philosophical questions', 'The human person, embodiment and relationships', 'Freedom, responsibility and ethical choices'],
  'Physical Education and Health': ['Fitness components and personal assessment', 'Movement skills, training principles and safety', 'Health habits, recreation and lifelong activity'],
  'Empowerment Technologies': ['Digital collaboration and productivity tools', 'Web content, design and responsible publishing', 'Digital citizenship, privacy and information security'],
  Entrepreneurship: ['Finding a customer problem and validating an opportunity', 'Designing a value proposition and simple business model', 'Testing costs, pricing and a responsible business plan'],
  'Research in Daily Life 1': ['Choosing a focused, researchable question', 'Reviewing sources and designing an ethical method', 'Collecting, organizing and interpreting evidence'],
  'Research in Daily Life 2': ['Preparing a research proposal and instruments', 'Analyzing findings and supporting conclusions', 'Writing, presenting and responsibly sharing a study'],
  'Filipino sa Piling Larangan': ['Layunin at wika sa piling larangang akademiko o propesyonal', 'Pagbasa at pagbuo ng dokumentong pangtrabaho', 'Pagsulat, pagwawasto at paglalahad ng ulat'],
  'English for Academic and Professional Purposes': ['Audience, purpose and conventions in academic writing', 'Synthesizing sources and supporting a claim', 'Professional correspondence and oral presentation'],
  'Applied Economics': ['Scarcity, choice and opportunity cost', 'Demand, supply and market outcomes', 'Economic policy, externalities and community welfare'],
  'Business Math': ['Percentages, discounts and markups', 'Simple and compound interest in financial choices', 'Cost, revenue, profit and break-even analysis'],
  'Organization and Management': ['Planning goals and organizing work', 'Leadership, motivation and team communication', 'Staffing, control and responsible management'],
  'Principles of Marketing': ['Understanding customers and market segments', 'Product, price, place and promotion decisions', 'Building a brand and evaluating a campaign'],
  'Work Immersion': ['Workplace expectations, rights and safety', 'Professional communication and task documentation', 'Reflecting on competencies and workplace learning'],
  'Bread and Pastry Production NC II': ['Kitchen safety, sanitation and ingredient preparation', 'Measuring, mixing and baking products consistently', 'Finishing, storing and evaluating baked products'],
  'Cookery NC II': ['Kitchen safety, mise en place and sanitation', 'Preparing ingredients and applying cooking methods', 'Plating, storing and evaluating a finished dish'],
  'Computer Systems Servicing NC II': ['Workplace safety, ESD and computer components', 'Assembling, configuring and maintaining a workstation', 'Diagnosing faults and documenting a service report'],
  'Pre-Calculus': ['Functions, polynomial and rational models', 'Exponential, logarithmic and inverse relationships', 'Trigonometric functions and real-world periodic models'],
  'Basic Calculus': ['Intuitive limits and continuity', 'Derivatives as rates of change', 'Accumulation and the meaning of definite integrals'],
  'General Biology 1': ['Biological molecules and cell structure', 'Membranes, transport and cellular energy', 'Cell division, inheritance and biological organization'],
  'General Biology 2': ['Organismal systems and homeostasis', 'Evolution, biodiversity and classification', 'Ecology, populations and ecosystem interactions'],
  'General Physics 1': ['Measurement, units, vectors and uncertainty', 'Motion graphs and one-dimensional kinematics', 'Forces, Newton’s laws and energy conservation'],
  'General Physics 2': ['Electric charge, fields and circuits', 'Magnetism and electromagnetic induction', 'Waves, optics and modern physics applications'],
  'General Chemistry 1': ['Atomic structure and periodic patterns', 'Chemical bonding, formulas and molecular shape', 'Balancing equations and conserving matter'],
  'General Chemistry 2': ['Solutions, concentration and particle interactions', 'Reaction rates and factors affecting collisions', 'Equilibrium, acids and bases in context'],
  'Business Finance': ['Financial goals, cash flows and time value of money', 'Sources of funds, costs and financial risk', 'Budgets, financial statements and informed decisions'],
  'Fundamentals of Accountancy, Business and Management 1': ['Business transactions and the accounting equation', 'Journalizing, posting and preparing a trial balance', 'Adjustments and basic financial statements'],
  'Fundamentals of Accountancy, Business and Management 2': ['Interpreting income and financial position reports', 'Merchandising, inventory and internal controls', 'Using accounting information for business decisions'],
  'Business Enterprise Simulation': ['Set up roles, workflow and business records', 'Process a simulated transaction and serve a customer', 'Review performance, correct records and improve operations'],
  'Creative Writing / Malikhaing Pagsulat': ['Obserbasyon, imahinasyon at malikhaing detalye', 'Tauhan, tagpuan, banghay at pananaw', 'Pagrebisa ng tula o kuwento gamit ang puna'],
  'Creative Nonfiction': ['Fact-checking, observation and ethical reporting', 'Scene, characterization and narrative structure', 'Drafting a fact-based essay with transparent sources'],
  'Disciplines and Ideas in the Social Sciences': ['Sociological perspectives on groups and institutions', 'Psychological and anthropological views of behavior', 'Comparing explanations of a Philippine social issue'],
  'Disciplines and Ideas in the Applied Social Sciences': ['Counseling, communication and social-work approaches', 'Needs assessment, referral and professional boundaries', 'Designing a responsive and ethical community intervention'],
  'Community Engagement, Solidarity, and Citizenship': ['Listening to a community and mapping shared concerns', 'Participation, inclusion and building solidarity', 'Planning and evaluating a community action project'],
  'Humanities 1': ['Human experience and ways of interpreting art', 'Form, symbol and meaning in a humanistic work', 'Writing an interpretation grounded in evidence'],
  'Humanities 2': ['Comparing artistic movements and cultural contexts', 'Identity, values and representation in creative work', 'Curating a small exhibit or interpretive presentation'],
  'Social Science 1': ['Individuals, groups and social institutions', 'Culture, norms and socialization in communities', 'Using evidence to explain a social pattern'],
  'Social Science 2': ['Inequality, development and social change', 'Public issues, institutions and competing perspectives', 'Evaluating civic responses with evidence'],
  'Creative Industries I: Arts and Design Appreciation and Production': ['Elements, principles and purposes of design', 'Researching a brief and planning an original concept', 'Producing, presenting and evaluating a creative output'],
  'Creative Industries II: Performing Arts': ['Interpreting a performance text and production brief', 'Rehearsal, ensemble practice and stage safety', 'Presenting a performance and reflecting on feedback'],
  'Sports Officiating and Activity Management': ['Rules, signals and impartial decision-making', 'Pre-event planning, equipment and risk checks', 'Managing an activity and documenting incidents fairly'],
  'Fitness, Sports and Recreation Leadership': ['Assessing needs and setting inclusive activity goals', 'Leading safe sessions with clear demonstrations', 'Adapting activities and evaluating participant progress'],
  'Coaching and Officiating': ['Coaching goals, communication and skill observation', 'Rules, positioning and consistent officiating', 'Feedback, conflict management and fair play'],
});

const SUBJECT_FAMILIES = Object.freeze({
  Mathematics: 'mathematics', 'General Mathematics': 'mathematics', 'Statistics and Probability': 'mathematics',
  'Business Math': 'mathematics', 'Pre-Calculus': 'mathematics', 'Basic Calculus': 'mathematics',
  'General Physics 1': 'science', 'General Physics 2': 'science', 'General Chemistry 1': 'science',
  'General Chemistry 2': 'science', 'General Biology 1': 'science', 'General Biology 2': 'science',
  'Earth and Life Science': 'science', 'Physical Science': 'science', Science: 'science',
  Filipino: 'language', English: 'language', 'Oral Communication in Context': 'language',
  'Reading and Writing Skills': 'language', 'Komunikasyon at Pananaliksik sa Wika at Kulturang Pilipino': 'language',
  "Pagbasa at Pagsusuri ng Iba't Ibang Teksto Tungo sa Pananaliksik": 'language',
  'English for Academic and Professional Purposes': 'language', 'Filipino sa Piling Larangan': 'language',
  'Creative Writing / Malikhaing Pagsulat': 'arts', 'Creative Nonfiction': 'arts',
  '21st Century Literature from the Philippines and the World': 'arts',
  'Contemporary Philippine Arts from the Regions': 'arts',
  'Creative Industries I: Arts and Design Appreciation and Production': 'arts',
  'Creative Industries II: Performing Arts': 'arts', MAPEH: 'wellness',
  'Physical Education and Health': 'wellness', 'Sports Officiating and Activity Management': 'wellness',
  'Fitness, Sports and Recreation Leadership': 'wellness', 'Coaching and Officiating': 'wellness',
  'Araling Panlipunan': 'social', 'Understanding Culture, Society and Politics': 'social',
  'Disciplines and Ideas in the Social Sciences': 'social',
  'Disciplines and Ideas in the Applied Social Sciences': 'social',
  'Community Engagement, Solidarity, and Citizenship': 'social',
  'Humanities 1': 'arts', 'Humanities 2': 'arts', 'Social Science 1': 'social', 'Social Science 2': 'social',
  'Introduction to the Philosophy of the Human Person': 'philosophy', 'Values Education': 'philosophy',
  'Applied Economics': 'business', Entrepreneurship: 'business', 'Business Finance': 'business',
  'Fundamentals of Accountancy, Business and Management 1': 'business',
  'Fundamentals of Accountancy, Business and Management 2': 'business',
  'Business Enterprise Simulation': 'business', 'Organization and Management': 'business',
  'Principles of Marketing': 'business',
  'Research in Daily Life 1': 'research', 'Research in Daily Life 2': 'research',
  TLE: 'vocational', 'Bread and Pastry Production NC II': 'vocational',
  'Cookery NC II': 'vocational', 'Computer Systems Servicing NC II': 'technology',
  'Empowerment Technologies': 'technology', 'Media and Information Literacy': 'technology',
  'Work Immersion': 'vocational', 'Personal Development': 'wellness',
});

const LESSON_FRAMES = Object.freeze({
  mathematics: [
    'Build meaning before choosing a procedure. Represent the idea with words, a diagram, a table or symbols; state what each quantity means and check whether the assumptions fit the problem.',
    'Work through a realistic example in small steps: identify knowns and unknowns, choose a suitable representation, show the calculation and interpret the result with units or context.',
    'Practice with a new situation. Explain why the method works, verify the answer with an estimate or a second representation, and correct the reasoning rather than only changing the final number.',
  ],
  science: [
    'Start with an observable question. Separate evidence from explanation, define important terms and use a model to describe the process. A scientific model is useful when its assumptions and limits are clear.',
    'Plan an investigation by identifying what changes, what is measured and what must be kept consistent. Record observations carefully, use suitable safety practices and distinguish measured results from guesses.',
    'Interpret the evidence before making a claim. Connect the claim to observations, identify uncertainty or alternative explanations, and describe what further test could strengthen the conclusion.',
  ],
  language: [
    'Identify the purpose, audience and context before interpreting or composing a text. Notice how word choice, structure and evidence shape meaning, and support interpretations with specific details from the text.',
    'Develop one clear central idea, arrange supporting points in a logical order and use transitions to show relationships. For research-based work, keep source notes so another reader can trace important claims.',
    'Revise for meaning first, then edit grammar, spelling and presentation. Read the work aloud or ask a peer to identify unclear sections; use feedback while preserving an appropriate and respectful voice.',
  ],
  arts: [
    'Observe the work before judging it. Identify its form, elements, materials and context, then explain how a specific choice contributes to mood, meaning or the audience’s experience.',
    'Plan an original response by setting an intention, selecting suitable techniques and considering the people or community represented. Test ideas in a draft or rehearsal before committing to a final version.',
    'Present the work with a short explanation of the choices made. Invite constructive feedback, distinguish personal preference from evidence-based critique and revise one aspect to improve clarity or impact.',
  ],
  social: [
    'Describe the issue in context and identify the people, institutions and conditions involved. Compare perspectives fairly; do not treat one person’s experience as proof of what an entire community believes.',
    'Examine sources for author, purpose, date and supporting evidence. Connect causes and consequences without assuming that events have only one cause, and identify whose perspective is missing.',
    'Make a reasoned conclusion using evidence and acknowledge limits. Suggest a practical, inclusive response and explain how affected people could participate in evaluating its results.',
  ],
  business: [
    'Begin with a real decision and identify who is affected. Define the terms, constraints and information needed; separate assumptions from facts before selecting a business or financial approach.',
    'Use a worked case: organize relevant figures or observations, compare at least two options and explain trade-offs such as cost, time, risk, quality and customer value.',
    'Prepare a short recommendation supported by evidence. Check calculations and records, consider ethical and community effects, then state what new information would cause you to revise the decision.',
  ],
  research: [
    'Turn a broad interest into a focused question that can be answered with evidence. Define the population or material being studied, explain why the question matters and check that it is manageable.',
    'Choose a method that fits the question. Plan how information will be collected and organized, protect privacy, seek informed participation where needed and avoid leading questions or invented data.',
    'Summarize what the evidence can and cannot show. Keep interpretations distinct from raw observations, acknowledge limitations and communicate conclusions accurately without overstating causation.',
  ],
  technology: [
    'Define the user need and the problem before selecting a tool. Map the information or workflow involved, check accessibility and privacy needs, and avoid collecting personal data that is not necessary.',
    'Build a small, testable solution or media product. Check the accuracy, usability and source of each important item; test with a realistic task and record issues rather than assuming it works.',
    'Publish or hand over the work responsibly. Credit sources, use appropriate permissions, protect accounts and files, and explain how feedback or a security concern should be reported.',
  ],
  vocational: [
    'Prepare the workspace before beginning: read the task instructions, identify hazards, select appropriate personal protective equipment and check tools or ingredients. Stop and ask for help if conditions are unsafe.',
    'Follow the procedure in sequence and use the specified measurements, tools and quality checks. Keep the work area organized, prevent contamination or damage, and record any deviation from the plan.',
    'Inspect the finished output against the task criteria. Clean and store equipment correctly, dispose of waste safely, and note one improvement that would make the next attempt safer or more consistent.',
  ],
  wellness: [
    'Set a realistic goal based on current ability, health needs and available space. Use an appropriate warm-up, choose safe equipment and understand when to stop and seek assistance.',
    'Practice the skill in manageable stages. Observe technique, use clear communication and adapt intensity or rules so participants can take part safely and fairly.',
    'Cool down and reflect on effort, safety and progress. Use feedback to plan the next session; avoid comparing people unfairly or treating one performance as a measure of personal worth.',
  ],
  philosophy: [
    'Turn an everyday experience into a clear question. Define key terms and identify the assumptions behind an initial answer; distinguish a reasoned argument from a personal reaction.',
    'Compare possible answers by giving reasons and considering a thoughtful objection. Use a concrete example to test whether a principle is consistent and respectful of other people.',
    'State a conclusion with supporting reasons and acknowledge a remaining uncertainty. Apply the idea to a responsible choice in school or community life and explain its likely effects.',
  ],
  general: [
    'Identify the module’s central idea and explain it in your own words. Clarify unfamiliar terms, connect the idea to prior learning and note what evidence or example would make the explanation convincing.',
    'Apply the idea to a realistic school, home or community situation. Organize relevant information, describe the steps taken and explain how the subject’s knowledge helps interpret the situation.',
    'Complete a short task that demonstrates the competency. Check the result against clear criteria, explain one challenge and reflect on how feedback could improve the next attempt.',
  ],
});

const LONG_FORM_READING_PARTS = Object.freeze([
  ['Orientation and learning goals', 'Begin by stating what the module investigates and what a learner should be able to explain or do by the end. Treat the goals as a map: return to them during study and use them to decide whether an answer is complete.', 'Write two questions you hope this topic will answer, then turn each into a clear learning goal.'],
  ['Prior knowledge and experience', 'Connect the new idea to an observation, skill or decision already familiar to you. Record what you already know separately from what you are assuming; prior experience is a starting point for inquiry, not proof by itself.', 'Describe a familiar example related to the topic and identify what you would need to verify before drawing a conclusion.'],
  ['Key vocabulary', 'Use subject vocabulary precisely. A definition should explain how a term is used in this lesson, distinguish it from a nearby concept and include an example or a non-example that makes the boundary clear.', 'Create a vocabulary table with a learner-friendly definition, an example and a question for each important term.'],
  ['Building the central concept', 'Break the central concept into smaller parts and explain how those parts relate. A useful explanation links a cause, rule, structure or purpose to an observable result instead of asking the reader to memorize an isolated statement.', 'Explain the central idea in your own words, then underline the sentence that gives the strongest reason for it.'],
  ['Models and representations', 'A diagram, table, timeline, equation, outline or physical model can make relationships easier to inspect. Choose a representation that fits the question, label it clearly and state what it leaves out so it is not mistaken for the whole situation.', 'Represent one important relationship in two different ways and explain which representation is easier to use for a particular question.'],
  ['A guided example', 'Study a complete example before attempting a new task. Notice the decisions made at each step, the information used and the checks applied. If a step seems to appear without explanation, pause and ask what evidence or rule supports it.', 'Annotate an example with the purpose of each step and identify one point where a different choice could change the result.'],
  ['Reasoning through choices', 'Many tasks allow more than one reasonable route. Compare options against explicit criteria such as accuracy, safety, clarity, fairness, time or available resources. Explain trade-offs rather than claiming that a choice is best without naming the goal.', 'List two possible approaches to the topic and defend the one that best fits a stated set of conditions.'],
  ['Comparing related ideas', 'Comparison reveals both shared features and important differences. Use the same criteria for each idea, example or method, then explain why a difference matters in practice. Avoid comparing unrelated details simply because they are easy to notice.', 'Make a comparison chart with at least two shared features, two differences and one practical consequence.'],
  ['Common errors and misconceptions', 'An error can come from a misunderstood term, an omitted condition, an incomplete source or a rushed step. Diagnose the reason before correcting the answer. A careful explanation of why an approach fails is often more useful than memorizing a replacement rule.', 'Invent a plausible incorrect answer about this topic, explain why someone might choose it and show how to improve the reasoning.'],
  ['A community connection', 'Place the topic in a realistic home, school, workplace or community setting. Consider who is affected, what information is available and what constraints matter. Use a respectful local perspective without assuming every community has identical needs or experiences.', 'Describe a practical local situation where the topic could help, and identify the people whose perspectives should be included.'],
  ['A step-by-step method', 'A reliable method makes its sequence and decision points visible. State what to prepare, what to do, what to observe and what to check. Adapt the method when conditions change, but explain the reason for each adaptation and maintain safety and accuracy.', 'Draft a numbered procedure for a related task and add a check that would catch a likely mistake.'],
  ['Evidence and explanation', 'Separate observation, recorded information and interpretation. A strong explanation points to relevant evidence and shows how it supports the claim; it also acknowledges uncertainty, missing information or another explanation that deserves consideration.', 'Write a claim about the topic, select supporting evidence and add one sentence describing a limitation.'],
  ['Practice with support', 'Start with a manageable problem and use prompts or worked notes as needed. Show intermediate reasoning so a teacher or peer can give useful feedback. When stuck, identify the exact step that is unclear instead of abandoning the whole task.', 'Complete a short practice task, marking each step you feel confident about and the one step where guidance would help.'],
  ['Independent practice', 'Try a new example without copying the worked solution. Select an appropriate strategy, make your reasoning visible and check the result against the task conditions. If the check fails, revisit the assumptions and process before changing an answer at random.', 'Solve or respond to a new case and write a brief check that could reveal an unsupported step.'],
  ['Collaboration and respectful discussion', 'Discussion is useful when participants explain their reasoning and listen for evidence, not when they compete to speak first. Ask clarifying questions, summarize another view accurately and disagree with an idea respectfully rather than judging the person.', 'Discuss the topic with a partner, record one point of agreement and one question that improved your understanding.'],
  ['Applied performance task', 'A performance task combines knowledge with a practical output. Define the audience and purpose, plan the work, use trustworthy information and keep a record of important decisions. Review the output against criteria before presenting or submitting it.', 'Create a small output that applies the topic to a real audience and explain the choices you made.'],
  ['Feedback and revision', 'Feedback is most useful when it names a specific strength and a next step. Compare comments with the task criteria, decide which change will improve the work and revise deliberately. Keep the original reasoning visible when a change affects your conclusion.', 'Revise one part of your practice work and note what changed, why it changed and how the revision improved it.'],
  ['Assessment and success criteria', 'Use clear criteria to judge understanding, not just completion. Check accuracy, explanation, evidence, organization and responsible practice as appropriate to the subject. If a criterion is not met, identify a concrete next action rather than treating the result as a fixed ability.', 'Build a short checklist for this module and use it to identify one strength and one learning target.'],
  ['Review and retrieval', 'Recall important ideas without first looking at the notes, then reopen the lesson to correct gaps. Retrieval practice helps reveal what is understood and what needs another example. Space review across several study sessions rather than relying only on last-minute rereading.', 'Write a five-sentence summary from memory, then compare it with the module and correct any missing or inaccurate point.'],
  ['Transfer to a new situation', 'Understanding is stronger when an idea can be adapted to a situation that looks different from the original example. Identify what remains the same, what has changed and which assumptions must be checked before applying a familiar method.', 'Apply the central idea to a new setting and explain which part of your approach had to change.'],
  ['Ethics, safety and responsibility', 'Consider how a decision affects people, information, resources and the environment. Follow relevant safety and privacy practices, credit other people’s work and seek qualified guidance when a task exceeds your role or knowledge.', 'Name one responsibility relevant to this topic and describe how you would demonstrate it in the activity.'],
  ['Reflection and next steps', 'Reflection turns an activity into future learning. Identify what became clearer, which strategy helped, where uncertainty remains and what you will do next. Use specific evidence from your work instead of a general statement that the task was easy or difficult.', 'Complete the sentence: “I can now ___ because ___; next I will ___.”'],
  ['Extension and further inquiry', 'A finished lesson can lead to a deeper question. Use reliable sources, compare their purpose and evidence, and keep notes that distinguish quotations from your own ideas. Choose an extension that is manageable and relevant rather than collecting information without a question.', 'Write one follow-up question and outline a safe, ethical way to investigate it.'],
  ['Glossary and module wrap-up', 'Bring the major ideas together by revisiting the module goals, key vocabulary and examples. A useful glossary explains meaning in context, while a useful summary shows how concepts connect and what evidence supports the explanation.', 'Choose five important terms, explain each in context and write a final paragraph connecting them to the module topic.'],
]);

function longFormLessonContent(subject, topic, family, moduleIndex) {
  const description = SUBJECT_DESCRIPTIONS[subject] || `Learn essential concepts and practical competencies for ${subject}.`;
  const frames = LESSON_FRAMES[family] || LESSON_FRAMES.general;
  const sections = LONG_FORM_READING_PARTS.map(([heading, guidance, activity], index) => {
    const frame = frames[(index + moduleIndex) % frames.length];
    return [
      `Part ${String(index + 1).padStart(2, '0')}: ${heading}`,
      `Learning focus: This part develops your understanding of ${topic.toLowerCase()} in ${subject}. ${description} Keep the module goals in view and connect each explanation to a reason, example or observable detail.`,
      `Teaching notes: ${guidance} ${frame}`,
      `Worked connection: Consider how ${topic.toLowerCase()} might appear in an everyday learning, home, workplace or community situation. Identify the people, information and conditions involved. Explain which subject idea helps interpret the situation, what evidence would be useful and what cannot yet be concluded.`,
      `Learning activity: ${activity} Show your working or explain your choices clearly enough that another learner can follow the reasoning. Use the vocabulary introduced in this module and check that your response addresses the stated purpose, not just one detail.`,
      `Self-check: Summarize the key idea without copying the lesson. Check accuracy, relevant evidence, completeness and responsible practice. If your explanation is unclear, return to the example, revise one step and describe what you changed.`,
    ].join('\n\n');
  });
  return `${description}\n\n${topic}\n\n${sections.join('\n\n')}`;
}

function catalogLessonsFor(subject) {
  const topics = SUBJECT_MODULE_TOPICS[subject];
  if (!topics || topics.length !== 3) {
    throw new Error(`Three subject-specific module topics are required for "${subject}".`);
  }
  const family = SUBJECT_FAMILIES[subject] || 'general';
  return topics.map((topic, index) => ({
    title: `Module ${index + 1}: ${topic}`,
    description: `${topic}. Work through the long-form reading and complete the module quiz.`,
    content: longFormLessonContent(subject, topic, family, index),
    resourceUrl: '',
    status: 'published',
    quiz: catalogQuizFor(subject, index),
  }));
}

function catalogQuizFor(subject, moduleIndex = 0) {
  const topics = SUBJECT_MODULE_TOPICS[subject];
  const topic = topics[moduleIndex];
  const otherTopics = topics.filter((_, index) => index !== moduleIndex);
  return {
    title: `${subject}: Module ${moduleIndex + 1} check`,
    status: 'published',
    passingScore: 60,
    maxAttempts: 3,
    questions: [
      q(`Which topic is the focus of Module ${moduleIndex + 1} in ${subject}?`, [otherTopics[0], topic, otherTopics[1], 'A topic unrelated to the course'], 1),
      q(`What should a learner do when applying ${topic.toLowerCase()}?`, ['Use relevant evidence or steps and check the reasoning', 'Ignore the task conditions', 'Copy a result without checking it', 'Avoid explaining the conclusion'], 0),
    ],
  };
}

function catalogCourseFor(gradeLevel, subject, seniorHighStrand = '') {
  const metadata = getSubjectMetadata(gradeLevel, subject, seniorHighStrand);
  const description = SUBJECT_DESCRIPTIONS[subject] || `Learn essential concepts and practical competencies for ${subject}.`;
  const baseTitle = subject === 'MAPEH'
    ? `MAPEH: Music, Arts, PE and Health`
    : subject;
  const title = seniorHighStrand && seniorHighStrand !== 'ALL'
    ? `${baseTitle} (${seniorHighStrand})`
    : baseTitle;

  const lessons = catalogLessonsFor(subject);

  return {
    title,
    description,
    gradeLevel,
    seniorHighStrand,
    subject,
    subjectCode: metadata.code,
    learningStrand: metadata.learningStrand,
    status: 'published',
    teacher: catalogTeacherFor(gradeLevel, subject, seniorHighStrand),
    lessons,
    quizzes: [
      {
        title: `${subject}: Competency check`,
        status: 'published',
        passingScore: 75,
        maxAttempts: 3,
        questions: [
          q(`A learner should apply ${subject} concepts by`, ['Making unsupported claims', 'Using evidence and clear reasoning', 'Ignoring safety', 'Copying another learner'], 1),
          q(`Which output best demonstrates competency in ${subject}?`, ['A meaningful application with reflection', 'An untouched workbook', 'An unexplained copied answer', 'An unfinished task'], 0),
          q(`After completing a ${subject} task, what should a learner do?`, ['Review, improve and explain the result', 'Ignore feedback', 'Delete the process', 'Assume the task was perfect'], 0),
        ],
      },
    ],
  };
}

function catalogTeacherFor(gradeLevel, subject, seniorHighStrand) {
  const teachers = gradeLevel < 11
    ? ['teacher4', 'teacher5', 'teacher6']
    : ['teacher', 'teacher2', 'teacher3', 'teacher7', 'teacher8', 'teacher9'];
  const subjectIndex = SUBJECTS_BY_GRADE[gradeLevel].indexOf(subject);
  const strandIndex = SHS_STRAND_VALUES.indexOf(seniorHighStrand);
  return teachers[(Math.max(subjectIndex, 0) + gradeLevel + Math.max(strandIndex, 0)) % teachers.length];
}

async function seedCatalogCourses(users) {
  let created = 0;
  const demoTeacherIds = TEACHER_KEYS
    .map((key) => users[key] && users[key]._id)
    .filter(Boolean);
  for (const gradeLevel of GRADE_LEVELS) {
    const entries = gradeLevel < 11
      ? SUBJECTS_BY_GRADE[gradeLevel].map((subject) => ({ subject, strand: '' }))
      : [
          ...getSubjectsForGradeAndStrand(gradeLevel, 'ALL').map((subject) => ({ subject, strand: 'ALL' })),
          ...SHS_STRAND_VALUES
            .filter((strand) => strand !== 'ALL')
            .flatMap((strand) =>
              getSubjectsForGradeAndStrand(gradeLevel, strand)
                .filter((subject) => !getSubjectsForGradeAndStrand(gradeLevel, 'ALL').includes(subject))
                .map((subject) => ({ subject, strand }))
            ),
        ];
    for (const { subject, strand } of entries) {
      const courseDef = catalogCourseFor(gradeLevel, subject, strand);
      const courseFilter = {
        gradeLevel,
        subject,
        title: courseDef.title,
        owner: { $in: demoTeacherIds },
      };
      if (strand) courseFilter.seniorHighStrand = strand;
      let course = await Course.findOne(courseFilter);
      if (!course) {
        const legacyTitle = strand && strand !== 'ALL' ? subject : courseDef.title;
        const legacyCourse = await Course.findOne({
          gradeLevel,
          subject,
          title: legacyTitle,
          owner: { $in: demoTeacherIds },
        });
        if (legacyCourse) {
          const legacyTitles = [
            `Foundations of ${subject}`,
            `${subject} in Everyday Life`,
            `Applying ${subject}`,
          ];
          const legacyCount = await Lesson.countDocuments({
            course: legacyCourse._id,
            title: { $in: legacyTitles },
          });
          if (legacyCount >= 2) course = legacyCourse;
        }
      }
      if (!course) {
        course = await Course.findOne({
          gradeLevel,
          subject,
          title: strand === 'ALL' ? courseDef.title : subject,
          owner: { $in: demoTeacherIds },
          seniorHighStrand: { $in: [null, '', 'ALL'] },
        });
        if (course) {
          const legacyCount = await Lesson.countDocuments({
            course: course._id,
            title: {
              $in: [
                `Foundations of ${subject}`,
                `${subject} in Everyday Life`,
                `Applying ${subject}`,
              ],
            },
          });
          if (legacyCount < 2) course = null;
        }
      }
      if (!course) {
        course = await Course.create({
          title: courseDef.title,
          description: courseDef.description,
          gradeLevel,
          seniorHighStrand: strand,
          subject,
          subjectCode: courseDef.subjectCode,
          learningStrand: courseDef.learningStrand,
          status: 'published',
          owner: users[courseDef.teacher]._id,
        });
        created++;
      }
      course.title = courseDef.title;
      course.owner = users[courseDef.teacher]._id;
      course.seniorHighStrand = strand;
      course.subjectCode = courseDef.subjectCode;
      course.learningStrand = courseDef.learningStrand;
      await course.save();

      const currentLessons = await Lesson.find({ course: course._id }).sort({ order: 1 });
      let nextOrder = currentLessons.reduce((max, lesson) => Math.max(max, lesson.order || 0), 0) + 1;
      const legacyTitles = [
        `Foundations of ${subject}`,
        `${subject} in Everyday Life`,
        `Applying ${subject}`,
      ];
      const seededLessons = [];
      for (let index = 0; index < courseDef.lessons.length; index += 1) {
        const lessonDef = courseDef.lessons[index];
        let lesson = currentLessons.find((item) => item.title === lessonDef.title);
        const legacy = !lesson && currentLessons.find((item) =>
          item.order === index + 1 && item.title === legacyTitles[index]
        );
        if (legacy) {
          lesson = legacy;
          lesson.title = lessonDef.title;
          lesson.description = lessonDef.description;
          lesson.content = lessonDef.content;
          lesson.resourceUrl = lessonDef.resourceUrl;
          lesson.status = lessonDef.status;
          await lesson.save();
        } else if (!lesson) {
          const preferredOrderIsFree = !currentLessons.some((item) => item.order === index + 1);
          lesson = await Lesson.create({
            title: lessonDef.title,
            description: lessonDef.description,
            content: lessonDef.content,
            resourceUrl: lessonDef.resourceUrl,
            status: lessonDef.status,
            course: course._id,
            order: preferredOrderIsFree ? index + 1 : nextOrder++,
          });
          currentLessons.push(lesson);
        }
        seededLessons.push(lesson);
      }

      for (let index = 0; index < seededLessons.length; index += 1) {
        const moduleQuiz = catalogQuizFor(subject, index);
        const quizTitles = [moduleQuiz.title];
        if (index === 0) quizTitles.push(`${subject}: Foundations check`);
        let quiz = await Quiz.findOne({ course: course._id, title: { $in: quizTitles } });
        if (!quiz) {
          quiz = await Quiz.create({
            ...moduleQuiz,
            course: course._id,
            lesson: seededLessons[index]._id,
          });
        } else {
          quiz.title = moduleQuiz.title;
          quiz.status = moduleQuiz.status;
          quiz.passingScore = moduleQuiz.passingScore;
          quiz.maxAttempts = moduleQuiz.maxAttempts;
          quiz.questions = moduleQuiz.questions;
          quiz.lesson = seededLessons[index]._id;
          await quiz.save();
        }
      }

      for (const quizDef of courseDef.quizzes) {
        const existingQuiz = await Quiz.exists({ course: course._id, title: quizDef.title });
        if (!existingQuiz) await Quiz.create({ ...quizDef, course: course._id });
      }
    }
  }
  return created;
}

const COURSES = [
  {
    title: 'Introduction to Web Development',
    description: 'Learn how the web works and build your first pages with HTML, CSS and a little JavaScript.',
    gradeLevel: 11,
    subject: 'Media and Information Literacy',
    status: 'published',
    teacher: 'teacher',
    lessons: [
      {
        title: 'How the web works',
        description: 'Browsers, servers and the request/response cycle.',
        content:
          'When you open a web page, your browser sends an HTTP request to a server. The server replies with a response, usually HTML.\n\nThe browser then reads the HTML, requests any CSS, JavaScript and images it references, and renders the page.',
        resourceUrl: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works',
        status: 'published',
        quiz: {
          title: 'How the web works: check your understanding',
          status: 'published',
          passingScore: 60,
          questions: [
            q('Which protocol do browsers use to request web pages?', ['FTP', 'HTTP', 'SMTP', 'SSH'], 1),
            q('What does a server usually send back for a page request?', ['A response, usually HTML', 'A new browser', 'An email', 'A database backup'], 0),
            q('Which of these is NOT fetched by the browser to render a page?', ['CSS files', 'Images', 'JavaScript files', 'The user’s keyboard'], 3),
          ],
        },
      },
      {
        title: 'HTML basics',
        description: 'Structure a page with headings, paragraphs, links and lists.',
        content:
          'HTML describes the structure of a page using elements such as <h1>, <p>, <a> and <ul>.\n\nUse headings for hierarchy, paragraphs for text and links to connect pages together.',
        resourceUrl: '',
        status: 'published',
      },
      {
        title: 'Styling with CSS',
        description: 'Colours, spacing and layout with cascading style sheets.',
        content:
          'CSS selects elements and applies rules to them. A rule has a selector and declarations, for example: p { color: navy; }.\n\nThe box model (content, padding, border, margin) controls spacing.',
        resourceUrl: '',
        status: 'published',
      },
      {
        title: 'Adding interactivity (draft)',
        description: 'JavaScript in the browser. Still being written.',
        content: 'This lesson is a draft and is not yet visible to learners.',
        resourceUrl: '',
        status: 'draft',
      },
    ],
    quizzes: [
      {
        title: 'HTML and CSS checkpoint',
        status: 'published',
        passingScore: 75,
        maxAttempts: 3,
        questions: [
          q('Which element creates the largest heading?', ['<h6>', '<h1>', '<head>', '<header>'], 1),
          q('Which CSS property changes the text colour?', ['font-style', 'text-align', 'color', 'background'], 2),
          q('In the box model, which layer is outermost?', ['Content', 'Padding', 'Border', 'Margin'], 3),
          q('Which tag creates a hyperlink?', ['<link>', '<a>', '<href>', '<nav>'], 1),
        ],
      },
    ],
  },
  {
    title: 'Study Skills for Online Learning',
    description: 'Practical habits for planning your time, taking notes and staying motivated while learning online.',
    gradeLevel: 12,
    subject: 'Personal Development',
    status: 'published',
    teacher: 'teacher2',
    lessons: [
      {
        title: 'Planning your week',
        description: 'Turn goals into a realistic schedule.',
        content: 'Block out short, regular study sessions. Consistency beats cramming.\n\nReview your plan at the end of each week and adjust.',
        resourceUrl: '',
        status: 'published',
        quiz: {
          title: 'Planning check',
          status: 'published',
          questions: [
            q('Which approach usually works best for studying?', ['One all-night session', 'Short, regular sessions', 'Only studying before exams', 'Never reviewing'], 1),
            q('How often should you review your plan?', ['Never', 'Weekly', 'Once a year', 'Only when behind'], 1),
          ],
        },
      },
      {
        title: 'Taking effective notes',
        description: 'Capture ideas in your own words.',
        content: 'Summarise in your own words rather than copying. Review notes within a day to strengthen memory.',
        resourceUrl: '',
        status: 'published',
      },
    ],
    quizzes: [],
  },
  {
    title: 'Advanced Topics (draft)',
    description: 'A course still being prepared; not visible to learners.',
    gradeLevel: 11,
    subject: 'Empowerment Technologies',
    status: 'draft',
    teacher: 'teacher',
    lessons: [],
    quizzes: [],
  },
];

async function ensureDemoUsers() {
  const users = {};
  for (const def of demoUsers()) {
    let user = await User.findOne({ email: def.email });
    if (user) {
      if (user.role !== def.role) {
        throw new Error(`Demo account ${def.email} already exists with role "${user.role}", expected "${def.role}".`);
      }
      if (def.role === 'learner') {
        let changed = false;
        if (user.name !== def.name) {
          user.name = def.name;
          changed = true;
        }
        if (user.gradeLevel !== def.gradeLevel) {
          user.gradeLevel = def.gradeLevel;
          changed = true;
        }
        if (user.seniorHighStrand !== (def.seniorHighStrand || '')) {
          user.seniorHighStrand = def.seniorHighStrand || '';
          changed = true;
        }
        const assignedTeacher = def.teacher ? users[def.teacher]._id : null;
        if (String(user.assignedTeacher || '') !== String(assignedTeacher || '')) {
          user.assignedTeacher = assignedTeacher;
          changed = true;
        }
        if (changed) await user.save();
      } else if (def.role === 'teacher') {
        let changed = false;
        if (user.name !== def.name) {
          user.name = def.name;
          changed = true;
        }
        if (user.teachingLevel !== def.teachingLevel) {
          user.teachingLevel = def.teachingLevel;
          changed = true;
        }
        if (changed) await user.save();
      }
      users[def.key] = user;
      continue;
    }

    user = await User.create({
      name: def.name,
      email: def.email,
      role: def.role,
      teachingLevel: def.role === 'teacher' ? def.teachingLevel : '',
      gradeLevel: def.role === 'learner' ? def.gradeLevel : null,
      seniorHighStrand: def.role === 'learner' ? def.seniorHighStrand || '' : '',
      passwordHash: await User.hashPassword(def.password),
      assignedTeacher: def.teacher ? users[def.teacher]._id : null,
      activationVerified: def.role === 'learner' ? true : null,
    });
    users[def.key] = user;
  }
  return users;
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo data when NODE_ENV=production.');
  }
  await connectDB();

  const reset = process.argv.includes('--reset');
  if (reset) {
    await Promise.all(
      [User, Course, Lesson, Quiz, QuizAttempt, Progress, Enrollment, Announcement, Material, Assignment, Submission, CommunityLearningCenter].map((model) => model.deleteMany({}))
    );
    console.log('Existing data deleted (--reset).');
  }
  const existingDemoData = !reset && await User.exists({
    email: new RegExp(`@${DOMAIN.replace(/\./g, '\\.')}$`),
  });
  const users = await ensureDemoUsers();
  const catalogCount = await seedCatalogCourses(users);
  console.log(`Subject catalog ready. ${catalogCount} new Grade 7–12 course(s) added or restored with three learning modules each.`);
  if (existingDemoData) {
    return;
  }

  const lessonsByTitle = {};
  const coursesByTitle = {};
  for (const courseDef of COURSES) {
    const seniorHighStrand = courseDef.gradeLevel >= 11 ? 'ALL' : '';
    const subjectMetadata = getSubjectMetadata(courseDef.gradeLevel, courseDef.subject, seniorHighStrand);
    const course = await Course.create({
      title: courseDef.title,
      description: courseDef.description,
      gradeLevel: courseDef.gradeLevel,
      seniorHighStrand,
      subject: courseDef.subject,
      subjectCode: subjectMetadata ? subjectMetadata.code : '',
      learningStrand: subjectMetadata ? subjectMetadata.learningStrand : '',
      status: courseDef.status,
      owner: users[courseDef.teacher]._id,
    });
    coursesByTitle[course.title] = course;

    let order = 1;
    for (const lessonDef of courseDef.lessons) {
      const { quiz, ...fields } = lessonDef;
      const lesson = await Lesson.create({ ...fields, course: course._id, order: order++ });
      lessonsByTitle[lesson.title] = lesson;
      if (quiz) await Quiz.create({ ...quiz, course: course._id, lesson: lesson._id });
    }
    for (const quizDef of courseDef.quizzes) {
      await Quiz.create({ ...quizDef, course: course._id });
    }
  }

  // Enrolments: learner 1 and 2 take the web course, learner 3 the study-skills course.
  const webCourse = coursesByTitle['Introduction to Web Development'];
  const skillsCourse = coursesByTitle['Study Skills for Online Learning'];
  for (const [learner, course] of [
    [users.learner, webCourse],
    [users.learner2, webCourse],
    [users.learner3, skillsCourse],
  ]) {
    await Enrollment.create({ learner: learner._id, course: course._id });
  }

  await Announcement.create({
    course: webCourse._id,
    author: users.teacher._id,
    title: 'Welcome to the course',
    message: 'Start with "How the web works", then try the quiz. You need 60% to pass it. Ask questions any time.',
  });

  // A shared reading link and an assignment (the seed adds no uploaded files; upload some in the app).
  await Material.create({
    course: webCourse._id,
    author: users.teacher._id,
    title: 'Course reading list',
    description: 'Background reading for the first weeks. Teachers can also upload files here.',
    resourceUrl: 'https://developer.mozilla.org/en-US/docs/Learn_web_development',
    status: 'published',
  });
  const assignment = await Assignment.create({
    course: webCourse._id,
    createdBy: users.teacher._id,
    title: 'Build a personal profile page',
    instructions:
      'Create a one-page personal profile with HTML and CSS.\n\nInclude a heading, a short introduction, a list of three interests and a link. Upload your .html and .css files (or a .zip) and add a short comment about what you learned.',
    dueDate: new Date(Date.now() + 7 * 86400000),
    maxPoints: 100,
    status: 'published',
  });
  await Submission.create({
    assignment: assignment._id,
    learner: users.learner._id,
    course: webCourse._id,
    comment: 'First draft of my profile page. Happy to revise it.',
    submittedAt: new Date(Date.now() - 86400000),
  });
  await Submission.create({
    assignment: assignment._id,
    learner: users.learner2._id,
    course: webCourse._id,
    comment: 'Done: all requirements included.',
    submittedAt: new Date(Date.now() - 2 * 86400000),
    grade: 92,
    feedback: 'Clean structure and good use of CSS. Next time, add alt text to images.',
    gradedAt: new Date(Date.now() - 86400000),
    gradedBy: users.teacher._id,
  });

  // Sample learner activity so dashboards and teacher views are not empty.
  const completeLesson = (learner, title, daysAgo) => {
    const lesson = lessonsByTitle[title];
    return Progress.create({
      learner: learner._id,
      lesson: lesson._id,
      course: lesson.course,
      completed: true,
      completedAt: new Date(Date.now() - daysAgo * 86400000),
    });
  };
  await completeLesson(users.learner, 'How the web works', 3);
  await completeLesson(users.learner, 'HTML basics', 2);
  await completeLesson(users.learner2, 'How the web works', 1);
  // Learner Two finishes everything in the web course, so a certificate is available.
  await completeLesson(users.learner2, 'HTML basics', 1);
  await completeLesson(users.learner2, 'Styling with CSS', 0);

  const attempt = async (learner, quizTitle, pickCorrect) => {
    const quiz = await Quiz.findOne({ title: quizTitle });
    const submitted = {};
    quiz.questions.forEach((question, index) => {
      const right = index < pickCorrect;
      submitted[String(question._id)] = String(
        right ? question.correctIndex : (question.correctIndex + 1) % question.choices.length
      );
    });
    const result = scoreAttempt(quiz.questions, submitted);
    await QuizAttempt.create({
      passingScore: quiz.passingScore,
      passed: result.percent >= quiz.passingScore,
      learner: learner._id,
      quiz: quiz._id,
      answers: result.answers,
      score: result.score,
      total: result.total,
      percent: result.percent,
    });
  };
  await attempt(users.learner, 'How the web works: check your understanding', 2);
  await attempt(users.learner2, 'How the web works: check your understanding', 3);
  await attempt(users.learner2, 'HTML and CSS checkpoint', 4);

  console.log('Demo data created.\n');
  console.log('Demo accounts (LOCAL USE ONLY):');
  for (const def of demoUsers()) {
    const usingDefault = !process.env[`SEED_${def.role === 'admin' ? 'ADMIN' : def.role.toUpperCase()}_PASSWORD`];
    console.log(`  ${def.role.padEnd(8)} ${def.email}${usingDefault ? `  (password: ${DEFAULT_DEMO_PASSWORD})` : '  (password from environment)'}`);
  }
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error('Seeding failed:', err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = {
  demoUsers,
  catalogCourseFor,
  catalogLessonsFor,
  ensureDemoUsers,
  seedCatalogCourses,
};
