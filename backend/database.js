const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const dataPath = path.join(__dirname, 'data');
const questionsPath = path.join(dataPath, 'questions.json');
const categoriesPath = path.join(dataPath, 'categories.json');
const reviewsPath = path.join(dataPath, 'reviews.json');

if (!fs.existsSync(dataPath)) {
  fs.mkdirSync(dataPath, { recursive: true });
}

const defaultCategories = [
  { id: '1', name: '算法' },
  { id: '2', name: '前端' },
  { id: '3', name: '后端node' }
];

const defaultQuestions = [
  {
    id: '1',
    category: '算法',
    title: '两数之和',
    description: '给定一个整数数组 nums 和一个整数目标值 target，请你在该数组中找出和为目标值 target 的那两个整数，并返回它们的数组下标。',
    answer: '使用哈希表，遍历数组时记录每个数的索引，检查 target - nums[i] 是否在哈希表中。',
    difficulty: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  },
  {
    id: '2',
    category: '前端',
    title: '什么是闭包？',
    description: '请解释 JavaScript 中的闭包概念及其应用场景。',
    answer: '闭包是指函数能够访问其词法作用域中的变量，即使该函数在其词法作用域之外执行。应用场景包括：数据私有化、函数工厂、柯里化等。',
    difficulty: 2,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  },
  {
    id: '3',
    category: '后端node',
    title: 'Express 中间件的工作原理',
    description: '请解释 Express.js 中间件的概念和执行顺序。',
    answer: 'Express 中间件是一个函数，可以访问请求对象、响应对象和下一个中间件函数。中间件按顺序执行，使用 next() 函数将控制权传递给下一个中间件。',
    difficulty: 2,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }
];

function initData() {
  if (!fs.existsSync(categoriesPath)) {
    fs.writeFileSync(categoriesPath, JSON.stringify(defaultCategories, null, 2));
  }
  
  if (!fs.existsSync(questionsPath)) {
    fs.writeFileSync(questionsPath, JSON.stringify(defaultQuestions, null, 2));
  }
  
  if (!fs.existsSync(reviewsPath)) {
    fs.writeFileSync(reviewsPath, JSON.stringify([], null, 2));
  }
}

initData();

function readCategories() {
  const data = fs.readFileSync(categoriesPath, 'utf-8');
  return JSON.parse(data);
}

function readQuestions() {
  const data = fs.readFileSync(questionsPath, 'utf-8');
  return JSON.parse(data);
}

function writeQuestions(questions) {
  fs.writeFileSync(questionsPath, JSON.stringify(questions, null, 2));
}

function readReviews() {
  const data = fs.readFileSync(reviewsPath, 'utf-8');
  return JSON.parse(data);
}

function writeReviews(reviews) {
  fs.writeFileSync(reviewsPath, JSON.stringify(reviews, null, 2));
}

const SPACED_REPETITION_INTERVALS = [1, 2, 4, 7, 15, 30, 60];

function calculateNextReview(review) {
  const intervalIndex = Math.min(review.consecutive_correct, SPACED_REPETITION_INTERVALS.length - 1);
  const days = SPACED_REPETITION_INTERVALS[intervalIndex];
  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + days);
  return nextDate.toISOString();
}

const db = {
  categories: {
    all: () => {
      return readCategories();
    }
  },
  
  questions: {
    all: (filters = {}) => {
      let questions = readQuestions();
      
      if (filters.category) {
        questions = questions.filter(q => q.category === filters.category);
      }
      
      if (filters.difficulty) {
        questions = questions.filter(q => q.difficulty === filters.difficulty);
      }
      
      return questions.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    },
    
    random: (count = 5, filters = {}) => {
      let questions = readQuestions();
      
      if (filters.category) {
        questions = questions.filter(q => q.category === filters.category);
      }
      
      if (filters.difficulty) {
        questions = questions.filter(q => q.difficulty === filters.difficulty);
      }
      
      const shuffled = [...questions];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      
      return shuffled.slice(0, count);
    },
    
    get: (id) => {
      const questions = readQuestions();
      return questions.find(q => q.id === id);
    },
    
    create: (data) => {
      const questions = readQuestions();
      const newQuestion = {
        id: uuidv4(),
        ...data,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      questions.push(newQuestion);
      writeQuestions(questions);
      return newQuestion;
    },
    
    update: (id, data) => {
      const questions = readQuestions();
      const index = questions.findIndex(q => q.id === id);
      
      if (index === -1) return null;
      
      questions[index] = {
        ...questions[index],
        ...data,
        updated_at: new Date().toISOString()
      };
      
      writeQuestions(questions);
      return questions[index];
    },
    
    delete: (id) => {
      const questions = readQuestions();
      const index = questions.findIndex(q => q.id === id);
      
      if (index === -1) return false;
      
      questions.splice(index, 1);
      writeQuestions(questions);
      
      const reviews = readReviews();
      const newReviews = reviews.filter(r => r.question_id !== id);
      writeReviews(newReviews);
      
      return true;
    },
    
    exportAll: () => {
      const questions = readQuestions();
      return {
        version: '1.0',
        exported_at: new Date().toISOString(),
        total: questions.length,
        questions: questions
      };
    },
    
    importAll: (importData, options = {}) => {
      const { merge = false } = options;
      const newQuestions = importData.questions || [];
      
      let questions = readQuestions();
      
      if (!merge) {
        questions = [];
      }
      
      const existingIds = new Set(questions.map(q => q.id));
      
      newQuestions.forEach(q => {
        let questionId = q.id;
        while (existingIds.has(questionId)) {
          questionId = uuidv4();
        }
        
        if (questionId !== q.id) {
          existingIds.add(questionId);
        }
        
        questions.push({
          ...q,
          id: questionId,
          created_at: q.created_at || new Date().toISOString(),
          updated_at: q.updated_at || new Date().toISOString()
        });
      });
      
      writeQuestions(questions);
      
      return {
        imported: newQuestions.length,
        total: questions.length
      };
    }
  },
  
  reviews: {
    getByQuestion: (questionId) => {
      const reviews = readReviews();
      return reviews.filter(r => r.question_id === questionId)
        .sort((a, b) => new Date(b.reviewed_at) - new Date(a.reviewed_at));
    },
    
    getDueQuestions: () => {
      const reviews = readReviews();
      const now = new Date().toISOString();
      
      const dueReviews = reviews.filter(r => r.next_review <= now);
      const questionIds = new Set(dueReviews.map(r => r.question_id));
      
      const questions = readQuestions();
      return questions.filter(q => questionIds.has(q.id));
    },
    
    addReview: (questionId, correct) => {
      const reviews = readReviews();
      let questionReviews = reviews.filter(r => r.question_id === questionId)
        .sort((a, b) => new Date(b.reviewed_at) - new Date(a.reviewed_at));
      
      let consecutiveCorrect = 0;
      if (correct && questionReviews.length > 0) {
        consecutiveCorrect = questionReviews[0].consecutive_correct + 1;
      } else if (correct) {
        consecutiveCorrect = 1;
      }
      
      const newReview = {
        id: uuidv4(),
        question_id: questionId,
        correct: correct,
        consecutive_correct: consecutiveCorrect,
        reviewed_at: new Date().toISOString(),
        next_review: null
      };
      
      if (correct) {
        newReview.next_review = calculateNextReview(newReview);
      } else {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        newReview.next_review = tomorrow.toISOString();
      }
      
      reviews.push(newReview);
      writeReviews(reviews);
      
      return newReview;
    },
    
    getStats: () => {
      const reviews = readReviews();
      const questions = readQuestions();
      
      const total = reviews.length;
      const correct = reviews.filter(r => r.correct).length;
      
      const now = new Date().toISOString();
      const due = reviews.filter(r => r.next_review && r.next_review <= now).length;
      
      const reviewedQuestionIds = new Set(reviews.map(r => r.question_id));
      const neverReviewed = questions.length - reviewedQuestionIds.size;
      
      return {
        total_reviews: total,
        correct_reviews: correct,
        accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
        due_count: due,
        never_reviewed: neverReviewed
      };
    }
  }
};

module.exports = db;
