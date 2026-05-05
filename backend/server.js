const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const db = require('./database');

const app = express();
const PORT = 3003;

app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));

app.get('/api/categories', (req, res) => {
  const categories = db.categories.all();
  res.json(categories);
});

app.get('/api/questions', (req, res) => {
  const { category, difficulty } = req.query;
  const filters = {};
  
  if (category) filters.category = category;
  if (difficulty) filters.difficulty = parseInt(difficulty);
  
  const questions = db.questions.all(filters);
  res.json(questions);
});

app.get('/api/questions/random', (req, res) => {
  const { count = 5, category, difficulty } = req.query;
  const filters = {};
  
  if (category) filters.category = category;
  if (difficulty) filters.difficulty = parseInt(difficulty);
  
  const questions = db.questions.random(parseInt(count), filters);
  res.json(questions);
});

app.get('/api/questions/:id', (req, res) => {
  const { id } = req.params;
  const question = db.questions.get(id);
  
  if (!question) {
    res.status(404).json({ error: '题目不存在' });
    return;
  }
  
  res.json(question);
});

app.post('/api/questions', (req, res) => {
  const { category, title, description, answer, difficulty } = req.body;
  
  if (!category || !title || !description || difficulty === undefined) {
    res.status(400).json({ error: '缺少必填字段' });
    return;
  }

  const newQuestion = db.questions.create({
    category,
    title,
    description,
    answer: answer || '',
    difficulty
  });
  
  res.json({ id: newQuestion.id, message: '题目添加成功' });
});

app.put('/api/questions/:id', (req, res) => {
  const { id } = req.params;
  const { category, title, description, answer, difficulty } = req.body;
  
  if (!category || !title || !description || difficulty === undefined) {
    res.status(400).json({ error: '缺少必填字段' });
    return;
  }

  const updatedQuestion = db.questions.update(id, {
    category,
    title,
    description,
    answer: answer || '',
    difficulty
  });
  
  if (!updatedQuestion) {
    res.status(404).json({ error: '题目不存在' });
    return;
  }
  
  res.json({ message: '题目更新成功' });
});

app.delete('/api/questions/:id', (req, res) => {
  const { id } = req.params;
  const success = db.questions.delete(id);
  
  if (!success) {
    res.status(404).json({ error: '题目不存在' });
    return;
  }
  
  res.json({ message: '题目删除成功' });
});

app.get('/api/export', (req, res) => {
  const exportData = db.questions.exportAll();
  res.json(exportData);
});

app.post('/api/import', (req, res) => {
  const { data, merge = false } = req.body;
  
  if (!data || !data.questions) {
    res.status(400).json({ error: '导入数据格式错误' });
    return;
  }

  try {
    const result = db.questions.importAll(data, { merge });
    res.json({ 
      message: `成功导入 ${result.imported} 道题目`,
      imported: result.imported,
      total: result.total
    });
  } catch (error) {
    res.status(500).json({ error: '导入失败: ' + error.message });
  }
});

app.get('/api/reviews/due', (req, res) => {
  const questions = db.reviews.getDueQuestions();
  res.json(questions);
});

app.post('/api/reviews', (req, res) => {
  const { question_id, correct } = req.body;
  
  if (!question_id || correct === undefined) {
    res.status(400).json({ error: '缺少必填字段' });
    return;
  }

  const review = db.reviews.addReview(question_id, correct);
  res.json(review);
});

app.get('/api/reviews/stats', (req, res) => {
  const stats = db.reviews.getStats();
  res.json(stats);
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
