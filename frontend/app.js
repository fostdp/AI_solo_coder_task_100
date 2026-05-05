const API_BASE = 'http://localhost:3003/api';

let categories = [];
let currentFilters = { category: '', difficulty: '' };
let currentQuestionId = null;

let mockState = {
    questions: [],
    currentIndex: 0,
    results: [],
    isTimedMode: false,
    timePerQuestion: 120,
    timeRemaining: 120,
    timerInterval: null,
    isPaused: false
};

let importData = null;
let notificationPermission = false;

document.addEventListener('DOMContentLoaded', async () => {
    await initCategories();
    initTabs();
    initFilters();
    initForm();
    initModal();
    initMockInterview();
    initDataManagement();
    initNotification();
    loadQuestions();
    loadReviewStats();
    loadDueQuestions();
    checkNotificationStatus();
});

async function apiFetch(endpoint, options = {}) {
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            },
            ...options
        });
        return await response.json();
    } catch (error) {
        console.error('API Error:', error);
        showToast('网络请求失败，请检查后端是否启动', 'error');
        return { error: error.message };
    }
}

async function initCategories() {
    categories = await apiFetch('/categories');
    
    const selects = [
        'filter-category', 
        'mock-category', 
        'form-category'
    ];
    
    selects.forEach(selectId => {
        const select = document.getElementById(selectId);
        if (!select) return;
        
        const placeholder = select.querySelector('option[value=""]');
        select.innerHTML = '';
        if (placeholder) {
            select.appendChild(placeholder.cloneNode(true));
        }
        
        categories.forEach(cat => {
            const option = document.createElement('option');
            option.value = cat.name;
            option.textContent = cat.name;
            select.appendChild(option);
        });
    });
}

function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            document.querySelectorAll('.tab-content').forEach(content => {
                content.classList.remove('active');
            });
            
            const tabName = btn.dataset.tab;
            const targetTab = document.getElementById(`tab-${tabName}`);
            if (targetTab) {
                targetTab.classList.add('active');
            }
            
            if (tabName === 'review') {
                loadDueQuestions();
            } else if (tabName === 'data') {
                loadReviewStats();
            }
        });
    });
}

function initFilters() {
    const searchBtn = document.getElementById('search-btn');
    const refreshBtn = document.getElementById('refresh-btn');
    
    if (searchBtn) {
        searchBtn.addEventListener('click', () => {
            currentFilters.category = document.getElementById('filter-category')?.value || '';
            currentFilters.difficulty = document.getElementById('filter-difficulty')?.value || '';
            loadQuestions();
        });
    }
    
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            const catSelect = document.getElementById('filter-category');
            const diffSelect = document.getElementById('filter-difficulty');
            if (catSelect) catSelect.value = '';
            if (diffSelect) diffSelect.value = '';
            currentFilters = { category: '', difficulty: '' };
            loadQuestions();
        });
    }
}

async function loadQuestions() {
    const listEl = document.getElementById('question-list');
    if (!listEl) return;
    
    listEl.innerHTML = '<div class="loading">加载中...</div>';
    
    let url = '/questions';
    const params = new URLSearchParams();
    
    if (currentFilters.category) {
        params.append('category', currentFilters.category);
    }
    if (currentFilters.difficulty) {
        params.append('difficulty', currentFilters.difficulty);
    }
    
    if (params.toString()) {
        url += `?${params.toString()}`;
    }
    
    const questions = await apiFetch(url);
    
    if (questions.error) {
        listEl.innerHTML = '<div class="empty-state">加载失败，请检查后端是否启动</div>';
        return;
    }
    
    if (questions.length === 0) {
        listEl.innerHTML = '<div class="empty-state">暂无题目，去添加一些吧！</div>';
        return;
    }
    
    listEl.innerHTML = questions.map(q => renderQuestionCard(q)).join('');
    
    listEl.querySelectorAll('.question-card').forEach(card => {
        card.addEventListener('click', () => {
            openQuestionModal(card.dataset.id);
        });
    });
}

async function loadDueQuestions() {
    const listEl = document.getElementById('review-list');
    if (!listEl) return;
    
    listEl.innerHTML = '<div class="loading">加载中...</div>';
    
    const questions = await apiFetch('/reviews/due');
    
    if (questions.error) {
        listEl.innerHTML = '<div class="empty-state">加载失败</div>';
        return;
    }
    
    if (questions.length === 0) {
        listEl.innerHTML = '<div class="empty-state">🎉 太棒了！今天没有需要复习的题目</div>';
        return;
    }
    
    listEl.innerHTML = questions.map(q => renderQuestionCard(q)).join('');
    
    listEl.querySelectorAll('.question-card').forEach(card => {
        card.addEventListener('click', () => {
            openQuestionModal(card.dataset.id);
        });
    });
}

async function loadReviewStats() {
    const stats = await apiFetch('/reviews/stats');
    
    if (stats.error) return;
    
    const statTotal = document.getElementById('stat-total');
    const statAccuracy = document.getElementById('stat-accuracy');
    const statDue = document.getElementById('stat-due');
    const statDueContainer = document.getElementById('stat-due-container');
    
    if (statTotal) statTotal.textContent = stats.total_reviews;
    if (statAccuracy) statAccuracy.textContent = `${stats.accuracy}%`;
    if (statDue) statDue.textContent = stats.due_count;
    
    if (statDueContainer && stats.due_count > 0) {
        statDueContainer.style.display = 'inline-flex';
    }
    
    const detailTotal = document.getElementById('detail-total');
    const detailCorrect = document.getElementById('detail-correct');
    const detailAccuracy = document.getElementById('detail-accuracy');
    const detailDue = document.getElementById('detail-due');
    
    if (detailTotal) detailTotal.textContent = stats.total_reviews;
    if (detailCorrect) detailCorrect.textContent = stats.correct_reviews;
    if (detailAccuracy) detailAccuracy.textContent = `${stats.accuracy}%`;
    if (detailDue) detailDue.textContent = stats.due_count;
}

function renderQuestionCard(question) {
    const difficultyText = {
        1: '⭐ 简单',
        2: '⭐⭐ 中等',
        3: '⭐⭐⭐ 困难'
    };
    
    return `
        <div class="question-card" data-id="${question.id}">
            <div class="question-header">
                <div class="question-title">${escapeHtml(question.title)}</div>
                <div class="question-tags">
                    <span class="tag tag-category">${escapeHtml(question.category)}</span>
                    <span class="tag tag-difficulty-${question.difficulty}">${difficultyText[question.difficulty]}</span>
                </div>
            </div>
            <div class="question-preview">${escapeHtml(question.description.substring(0, 100))}${question.description.length > 100 ? '...' : ''}</div>
        </div>
    `;
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function initForm() {
    const difficultyStars = document.querySelectorAll('.star-rating .star');
    const difficultyInput = document.getElementById('form-difficulty');
    
    if (!difficultyInput) return;
    
    function setDifficulty(value) {
        difficultyInput.value = value;
        difficultyStars.forEach((star, index) => {
            star.classList.toggle('active', index < value);
        });
    }
    
    setDifficulty(1);
    
    difficultyStars.forEach(star => {
        star.addEventListener('click', () => {
            setDifficulty(parseInt(star.dataset.value));
        });
        
        star.addEventListener('mouseenter', () => {
            const value = parseInt(star.dataset.value);
            difficultyStars.forEach((s, index) => {
                s.classList.toggle('active', index < value);
            });
        });
    });
    
    const starRating = document.querySelector('.star-rating');
    if (starRating) {
        starRating.addEventListener('mouseleave', () => {
            setDifficulty(parseInt(difficultyInput.value));
        });
    }
    
    const form = document.getElementById('question-form');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const editId = document.getElementById('edit-id');
            const id = editId ? editId.value : '';
            
            const category = document.getElementById('form-category')?.value;
            const title = document.getElementById('form-title-input')?.value;
            const description = document.getElementById('form-description')?.value;
            const answer = document.getElementById('form-answer')?.value;
            const difficulty = parseInt(difficultyInput.value);
            
            const data = {
                category,
                title,
                description,
                answer: answer || '',
                difficulty
            };
            
            let result;
            if (id) {
                result = await apiFetch(`/questions/${id}`, {
                    method: 'PUT',
                    body: JSON.stringify(data)
                });
            } else {
                result = await apiFetch('/questions', {
                    method: 'POST',
                    body: JSON.stringify(data)
                });
            }
            
            if (result.error) {
                showToast(result.error, 'error');
                return;
            }
            
            showToast(id ? '更新成功！' : '添加成功！', 'success');
            resetForm();
            loadQuestions();
            
            setTimeout(() => {
                const listTab = document.querySelector('.tab-btn[data-tab="list"]');
                if (listTab) listTab.click();
            }, 800);
        });
    }
    
    const cancelBtn = document.getElementById('cancel-edit-btn');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', resetForm);
    }
}

function resetForm() {
    const form = document.getElementById('question-form');
    if (form) form.reset();
    
    const editId = document.getElementById('edit-id');
    if (editId) editId.value = '';
    
    const formTitle = document.getElementById('form-title');
    if (formTitle) formTitle.textContent = '📝 添加新题目';
    
    const cancelBtn = document.getElementById('cancel-edit-btn');
    if (cancelBtn) cancelBtn.style.display = 'none';
    
    const stars = document.querySelectorAll('.star-rating .star');
    const difficultyInput = document.getElementById('form-difficulty');
    
    if (difficultyInput) {
        stars.forEach((star, index) => {
            star.classList.toggle('active', index < 1);
        });
        difficultyInput.value = 1;
    }
}

async function openEditMode(id) {
    const question = await apiFetch(`/questions/${id}`);
    
    if (question.error) {
        showToast('加载题目失败', 'error');
        return;
    }
    
    const editId = document.getElementById('edit-id');
    const formCategory = document.getElementById('form-category');
    const formTitleInput = document.getElementById('form-title-input');
    const formDescription = document.getElementById('form-description');
    const formAnswer = document.getElementById('form-answer');
    const formDifficulty = document.getElementById('form-difficulty');
    const formTitle = document.getElementById('form-title');
    const cancelBtn = document.getElementById('cancel-edit-btn');
    const addTab = document.querySelector('.tab-btn[data-tab="add"]');
    
    if (editId) editId.value = question.id;
    if (formCategory) formCategory.value = question.category;
    if (formTitleInput) formTitleInput.value = question.title;
    if (formDescription) formDescription.value = question.description;
    if (formAnswer) formAnswer.value = question.answer || '';
    if (formDifficulty) formDifficulty.value = question.difficulty;
    
    const stars = document.querySelectorAll('.star-rating .star');
    stars.forEach((star, index) => {
        star.classList.toggle('active', index < question.difficulty);
    });
    
    if (formTitle) formTitle.textContent = '✏️ 编辑题目';
    if (cancelBtn) cancelBtn.style.display = 'inline-block';
    
    closeModal();
    if (addTab) addTab.click();
}

function initModal() {
    const overlay = document.getElementById('modal-overlay');
    const closeBtn = document.getElementById('modal-close');
    const editBtn = document.getElementById('modal-edit');
    const deleteBtn = document.getElementById('modal-delete');
    const reviewCorrectBtn = document.getElementById('modal-review-correct');
    const reviewWrongBtn = document.getElementById('modal-review-wrong');
    
    if (overlay) {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                closeModal();
            }
        });
    }
    
    if (closeBtn) {
        closeBtn.addEventListener('click', closeModal);
    }
    
    if (editBtn) {
        editBtn.addEventListener('click', () => {
            if (currentQuestionId) {
                openEditMode(currentQuestionId);
            }
        });
    }
    
    if (deleteBtn) {
        deleteBtn.addEventListener('click', async () => {
            if (!currentQuestionId) return;
            
            if (confirm('确定要删除这道题目吗？')) {
                const result = await apiFetch(`/questions/${currentQuestionId}`, {
                    method: 'DELETE'
                });
                
                if (result.error) {
                    showToast(result.error, 'error');
                    return;
                }
                
                showToast('删除成功！', 'success');
                closeModal();
                loadQuestions();
                loadReviewStats();
            }
        });
    }
    
    if (reviewCorrectBtn) {
        reviewCorrectBtn.addEventListener('click', async () => {
            await submitReview(true);
        });
    }
    
    if (reviewWrongBtn) {
        reviewWrongBtn.addEventListener('click', async () => {
            await submitReview(false);
        });
    }
}

async function submitReview(correct) {
    if (!currentQuestionId) return;
    
    const result = await apiFetch('/reviews', {
        method: 'POST',
        body: JSON.stringify({
            question_id: currentQuestionId,
            correct: correct
        })
    });
    
    if (result.error) {
        showToast(result.error, 'error');
        return;
    }
    
    showToast(correct ? '✅ 答对了！复习已记录' : '❌ 答错了，明天再复习', 'success');
    closeModal();
    loadReviewStats();
    loadDueQuestions();
    
    if (notificationPermission && correct) {
        scheduleNotification(result.next_review);
    }
}

async function openQuestionModal(id) {
    currentQuestionId = id;
    const question = await apiFetch(`/questions/${id}`);
    
    if (question.error) {
        showToast('加载题目失败', 'error');
        return;
    }
    
    const difficultyText = {
        1: '⭐ 简单',
        2: '⭐⭐ 中等',
        3: '⭐⭐⭐ 困难'
    };
    
    const modalTitle = document.getElementById('modal-title');
    const modalBody = document.getElementById('modal-body');
    const overlay = document.getElementById('modal-overlay');
    
    if (modalTitle) modalTitle.textContent = question.title;
    
    if (modalBody) {
        modalBody.innerHTML = `
            <div class="detail-section">
                <div class="detail-label">分类</div>
                <div class="detail-value">${escapeHtml(question.category)}</div>
            </div>
            <div class="detail-section">
                <div class="detail-label">难度</div>
                <div class="detail-value">${difficultyText[question.difficulty]}</div>
            </div>
            <div class="detail-section">
                <div class="detail-label">题目描述</div>
                <div class="detail-value" style="white-space: pre-wrap;">${escapeHtml(question.description)}</div>
            </div>
            ${question.answer ? `
            <div class="detail-section">
                <div class="detail-label">我的答案</div>
                <div class="detail-value" style="white-space: pre-wrap; background-color: #f8f9fa; padding: 15px; border-radius: 8px;">${escapeHtml(question.answer)}</div>
            </div>
            ` : ''}
        `;
    }
    
    if (overlay) overlay.classList.add('active');
}

function closeModal() {
    const overlay = document.getElementById('modal-overlay');
    if (overlay) overlay.classList.remove('active');
    currentQuestionId = null;
}

function initMockInterview() {
    const modeSelect = document.getElementById('mock-mode');
    const timedOptions = document.getElementById('timed-options');
    const startBtn = document.getElementById('start-mock-btn');
    const reMockBtn = document.getElementById('re-mock-btn');
    const newMockBtn = document.getElementById('new-mock-btn');
    const showAnswersBtn = document.getElementById('show-answers-btn');
    const reviewMistakesBtn = document.getElementById('review-mistakes-btn');
    const pauseBtn = document.getElementById('pause-timer-btn');
    const nextBtn = document.getElementById('next-question-btn');
    const finishBtn = document.getElementById('finish-mock-btn');
    
    if (modeSelect && timedOptions) {
        modeSelect.addEventListener('change', () => {
            timedOptions.style.display = modeSelect.value === 'timed' ? 'flex' : 'none';
        });
    }
    
    if (startBtn) {
        startBtn.addEventListener('click', startMock);
    }
    
    if (reMockBtn) {
        reMockBtn.addEventListener('click', () => {
            resetMockUI();
            startMock();
        });
    }
    
    if (newMockBtn) {
        newMockBtn.addEventListener('click', () => {
            resetMockUI();
            showSettings();
        });
    }
    
    if (showAnswersBtn) {
        showAnswersBtn.addEventListener('click', showAllAnswers);
    }
    
    if (reviewMistakesBtn) {
        reviewMistakesBtn.addEventListener('click', reviewMistakes);
    }
    
    if (pauseBtn) {
        pauseBtn.addEventListener('click', togglePause);
    }
    
    if (nextBtn) {
        nextBtn.addEventListener('click', () => {
            if (mockState.isTimedMode) {
                submitCurrentAnswer();
                nextTimedQuestion();
            }
        });
    }
    
    if (finishBtn) {
        finishBtn.addEventListener('click', () => {
            if (confirm('确定要结束面试吗？')) {
                submitCurrentAnswer();
                showResults();
            }
        });
    }
}

async function startMock() {
    const countInput = document.getElementById('mock-count');
    const categorySelect = document.getElementById('mock-category');
    const difficultySelect = document.getElementById('mock-difficulty');
    const modeSelect = document.getElementById('mock-mode');
    const timePerQuestionSelect = document.getElementById('time-per-question');
    
    const count = countInput ? parseInt(countInput.value) || 5 : 5;
    const category = categorySelect ? categorySelect.value : '';
    const difficulty = difficultySelect ? difficultySelect.value : '';
    mockState.isTimedMode = modeSelect ? modeSelect.value === 'timed' : false;
    mockState.timePerQuestion = timePerQuestionSelect ? parseInt(timePerQuestionSelect.value) || 120 : 120;
    
    let url = `/questions/random?count=${count}`;
    if (category) url += `&category=${encodeURIComponent(category)}`;
    if (difficulty) url += `&difficulty=${difficulty}`;
    
    const questions = await apiFetch(url);
    
    if (questions.error) {
        showToast(questions.error, 'error');
        return;
    }
    
    if (questions.length === 0) {
        showToast('没有找到符合条件的题目', 'error');
        return;
    }
    
    mockState.questions = questions;
    mockState.currentIndex = 0;
    mockState.results = [];
    
    if (mockState.isTimedMode) {
        hideSettings();
        showTimedQuestion();
    } else {
        hideSettings();
        showQuestions();
    }
}

function hideSettings() {
    const settingsPanel = document.getElementById('mock-settings-panel');
    if (settingsPanel) settingsPanel.style.display = 'none';
}

function showSettings() {
    const settingsPanel = document.getElementById('mock-settings-panel');
    const mockQuestions = document.getElementById('mock-questions');
    const mockControls = document.getElementById('mock-controls');
    const timerPanel = document.getElementById('timer-panel');
    const questionPanel = document.getElementById('current-question-panel');
    const resultsPanel = document.getElementById('results-panel');
    
    if (settingsPanel) settingsPanel.style.display = 'flex';
    if (mockQuestions) mockQuestions.innerHTML = '';
    if (mockControls) mockControls.style.display = 'none';
    if (timerPanel) timerPanel.style.display = 'none';
    if (questionPanel) questionPanel.style.display = 'none';
    if (resultsPanel) resultsPanel.style.display = 'none';
}

function showTimedQuestion() {
    const timerPanel = document.getElementById('timer-panel');
    const questionPanel = document.getElementById('current-question-panel');
    const question = mockState.questions[mockState.currentIndex];
    
    const difficultyText = {
        1: '⭐ 简单',
        2: '⭐⭐ 中等',
        3: '⭐⭐⭐ 困难'
    };
    
    const timerText = document.getElementById('timer-text');
    const currentNum = document.getElementById('current-question-num');
    const totalNum = document.getElementById('total-question-num');
    const questionIndex = document.getElementById('current-question-index');
    const questionTitle = document.getElementById('current-question-title');
    const questionCategory = document.getElementById('current-question-category');
    const questionDifficulty = document.getElementById('current-question-difficulty');
    const questionDescription = document.getElementById('current-question-description');
    const isCorrectCheckbox = document.getElementById('is-correct-checkbox');
    const userAnswerInput = document.getElementById('user-answer-input');
    
    mockState.timeRemaining = mockState.timePerQuestion;
    mockState.isPaused = false;
    
    if (timerText) timerText.textContent = formatTime(mockState.timeRemaining);
    if (currentNum) currentNum.textContent = mockState.currentIndex + 1;
    if (totalNum) totalNum.textContent = mockState.questions.length;
    if (questionIndex) questionIndex.textContent = mockState.currentIndex + 1;
    if (questionTitle) questionTitle.textContent = question.title;
    if (questionCategory) questionCategory.textContent = question.category;
    if (questionDifficulty) {
        questionDifficulty.textContent = difficultyText[question.difficulty];
        questionDifficulty.className = `tag tag-difficulty-${question.difficulty}`;
    }
    if (questionDescription) questionDescription.textContent = question.description;
    if (isCorrectCheckbox) isCorrectCheckbox.checked = false;
    if (userAnswerInput) userAnswerInput.value = '';
    
    if (timerPanel) timerPanel.style.display = 'block';
    if (questionPanel) questionPanel.style.display = 'block';
    
    startTimer();
}

function startTimer() {
    const progressBar = document.getElementById('timer-progress-bar');
    const timerText = document.getElementById('timer-text');
    const pauseBtn = document.getElementById('pause-timer-btn');
    
    if (progressBar) {
        progressBar.style.width = '100%';
        progressBar.classList.remove('warning', 'danger');
    }
    
    if (pauseBtn) pauseBtn.textContent = '⏸️ 暂停';
    
    if (mockState.timerInterval) {
        clearInterval(mockState.timerInterval);
    }
    
    mockState.timerInterval = setInterval(() => {
        if (mockState.isPaused) return;
        
        mockState.timeRemaining--;
        
        if (timerText) timerText.textContent = formatTime(mockState.timeRemaining);
        
        const percent = (mockState.timeRemaining / mockState.timePerQuestion) * 100;
        if (progressBar) {
            progressBar.style.width = `${percent}%`;
            
            if (percent <= 20) {
                progressBar.classList.add('danger');
                progressBar.classList.remove('warning');
            } else if (percent <= 40) {
                progressBar.classList.add('warning');
                progressBar.classList.remove('danger');
            }
        }
        
        if (mockState.timeRemaining <= 0) {
            submitCurrentAnswer();
            nextTimedQuestion();
        }
    }, 1000);
}

function togglePause() {
    const pauseBtn = document.getElementById('pause-timer-btn');
    
    mockState.isPaused = !mockState.isPaused;
    
    if (pauseBtn) {
        pauseBtn.textContent = mockState.isPaused ? '▶️ 继续' : '⏸️ 暂停';
    }
}

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function submitCurrentAnswer() {
    if (mockState.currentIndex >= mockState.results.length) {
        const isCorrectCheckbox = document.getElementById('is-correct-checkbox');
        const correct = isCorrectCheckbox ? isCorrectCheckbox.checked : false;
        
        mockState.results.push({
            questionId: mockState.questions[mockState.currentIndex].id,
            correct: correct
        });
    }
}

function nextTimedQuestion() {
    mockState.currentIndex++;
    
    if (mockState.currentIndex >= mockState.questions.length) {
        showResults();
        return;
    }
    
    showTimedQuestion();
}

function showQuestions() {
    const container = document.getElementById('mock-questions');
    const mockControls = document.getElementById('mock-controls');
    const difficultyText = {
        1: '⭐ 简单',
        2: '⭐⭐ 中等',
        3: '⭐⭐⭐ 困难'
    };
    
    if (container) {
        container.innerHTML = mockState.questions.map((q, index) => `
            <div class="mock-question-card">
                <div class="mock-question-title">
                    <span class="mock-question-number">${index + 1}</span>
                    ${escapeHtml(q.title)}
                    <span class="tag tag-category" style="margin-left: auto;">${escapeHtml(q.category)}</span>
                    <span class="tag tag-difficulty-${q.difficulty}">${difficultyText[q.difficulty]}</span>
                </div>
                <div class="mock-question-description">${escapeHtml(q.description)}</div>
                ${q.answer ? `
                <div class="mock-question-answer">
                    <div class="answer-toggle">💡 显示答案</div>
                    <div class="answer-content">${escapeHtml(q.answer)}</div>
                </div>
                ` : ''}
            </div>
        `).join('');
    }
    
    if (mockControls) mockControls.style.display = 'flex';
    
    if (container) {
        container.querySelectorAll('.answer-toggle').forEach(toggle => {
            toggle.addEventListener('click', () => {
                const content = toggle.nextElementSibling;
                content.classList.toggle('visible');
                toggle.textContent = content.classList.contains('visible') ? '🙈 隐藏答案' : '💡 显示答案';
            });
        });
    }
}

function showAllAnswers() {
    const contents = document.querySelectorAll('.answer-content');
    const toggles = document.querySelectorAll('.answer-toggle');
    const btn = document.getElementById('show-answers-btn');
    
    const allVisible = Array.from(contents).every(c => c.classList.contains('visible'));
    
    contents.forEach(content => {
        content.classList.toggle('visible', !allVisible);
    });
    
    toggles.forEach(toggle => {
        toggle.textContent = !allVisible ? '🙈 隐藏答案' : '💡 显示答案';
    });
    
    if (btn) btn.textContent = !allVisible ? '🙈 隐藏所有答案' : '💡 显示所有答案';
}

function reviewMistakes() {
    mockState.questions = mockState.questions.filter((q, index) => {
        return mockState.results[index] && !mockState.results[index].correct;
    });
    
    if (mockState.questions.length === 0) {
        showToast('🎉 太棒了！没有错题需要复习', 'success');
        return;
    }
    
    mockState.currentIndex = 0;
    mockState.results = [];
    showQuestions();
}

function showResults() {
    if (mockState.timerInterval) {
        clearInterval(mockState.timerInterval);
        mockState.timerInterval = null;
    }
    
    const timerPanel = document.getElementById('timer-panel');
    const questionPanel = document.getElementById('current-question-panel');
    const resultsPanel = document.getElementById('results-panel');
    
    if (timerPanel) timerPanel.style.display = 'none';
    if (questionPanel) questionPanel.style.display = 'none';
    
    const total = mockState.questions.length;
    const correct = mockState.results.filter(r => r.correct).length;
    const wrong = total - correct;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
    
    const resultTotal = document.getElementById('result-total');
    const resultCorrect = document.getElementById('result-correct');
    const resultWrong = document.getElementById('result-wrong');
    const resultAccuracy = document.getElementById('result-accuracy');
    
    if (resultTotal) resultTotal.textContent = total;
    if (resultCorrect) resultCorrect.textContent = correct;
    if (resultWrong) resultWrong.textContent = wrong;
    if (resultAccuracy) resultAccuracy.textContent = `${accuracy}%`;
    
    saveMockResults();
    
    if (resultsPanel) resultsPanel.style.display = 'block';
    
    loadReviewStats();
}

async function saveMockResults() {
    for (let i = 0; i < mockState.results.length; i++) {
        const result = mockState.results[i];
        
        await apiFetch('/reviews', {
            method: 'POST',
            body: JSON.stringify({
                question_id: result.questionId,
                correct: result.correct
            })
        });
    }
}

function resetMockUI() {
    const mockQuestions = document.getElementById('mock-questions');
    const mockControls = document.getElementById('mock-controls');
    const timerPanel = document.getElementById('timer-panel');
    const questionPanel = document.getElementById('current-question-panel');
    const resultsPanel = document.getElementById('results-panel');
    
    if (mockQuestions) mockQuestions.innerHTML = '';
    if (mockControls) mockControls.style.display = 'none';
    if (timerPanel) timerPanel.style.display = 'none';
    if (questionPanel) questionPanel.style.display = 'none';
    if (resultsPanel) resultsPanel.style.display = 'none';
    
    if (mockState.timerInterval) {
        clearInterval(mockState.timerInterval);
        mockState.timerInterval = null;
    }
}

function initDataManagement() {
    const exportBtn = document.getElementById('export-btn');
    const selectFileBtn = document.getElementById('select-file-btn');
    const importFile = document.getElementById('import-file');
    const confirmImportBtn = document.getElementById('confirm-import-btn');
    
    if (exportBtn) {
        exportBtn.addEventListener('click', exportQuestions);
    }
    
    if (selectFileBtn && importFile) {
        selectFileBtn.addEventListener('click', () => {
            importFile.click();
        });
        
        importFile.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    importData = JSON.parse(event.target.result);
                    
                    if (!importData.questions || !Array.isArray(importData.questions)) {
                        throw new Error('无效的文件格式');
                    }
                    
                    const importPreview = document.getElementById('import-preview');
                    const importInfo = document.getElementById('import-info-text');
                    
                    if (importInfo) {
                        importInfo.textContent = `检测到 ${importData.questions.length} 道题目，版本: ${importData.version || '未知'}`;
                    }
                    if (importPreview) importPreview.style.display = 'block';
                    
                } catch (err) {
                    showToast('文件格式错误，请选择有效的JSON文件', 'error');
                }
            };
            reader.readAsText(file);
        });
    }
    
    if (confirmImportBtn) {
        confirmImportBtn.addEventListener('click', async () => {
            if (!importData) {
                showToast('请先选择文件', 'error');
                return;
            }
            
            const mergeRadio = document.querySelector('input[name="import-mode"][value="merge"]');
            const merge = mergeRadio ? mergeRadio.checked : true;
            
            const result = await apiFetch('/import', {
                method: 'POST',
                body: JSON.stringify({
                    data: importData,
                    merge: merge
                })
            });
            
            if (result.error) {
                showToast(result.error, 'error');
                return;
            }
            
            showToast(`成功导入 ${result.imported} 道题目，当前共 ${result.total} 道`, 'success');
            
            importData = null;
            const importPreview = document.getElementById('import-preview');
            if (importPreview) importPreview.style.display = 'none';
            
            loadQuestions();
            loadReviewStats();
        });
    }
}

async function exportQuestions() {
    const data = await apiFetch('/export');
    
    if (data.error) {
        showToast('导出失败', 'error');
        return;
    }
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `interview-questions-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showToast('导出成功！', 'success');
}

function initNotification() {
    const notifyBtn = document.getElementById('notify-btn');
    
    if (notifyBtn) {
        notifyBtn.addEventListener('click', () => {
            if (notificationPermission) {
                disableNotifications();
            } else {
                requestNotificationPermission();
            }
        });
    }
}

function checkNotificationStatus() {
    const status = localStorage.getItem('notificationEnabled') === 'true';
    const granted = Notification.permission === 'granted';
    
    notificationPermission = status && granted;
    updateNotifyButton();
}

function requestNotificationPermission() {
    if (!('Notification' in window)) {
        showToast('您的浏览器不支持通知功能', 'error');
        return;
    }
    
    Notification.requestPermission().then(permission => {
        if (permission === 'granted') {
            notificationPermission = true;
            localStorage.setItem('notificationEnabled', 'true');
            showToast('通知已开启！', 'success');
            
            showTestNotification();
        } else {
            showToast('通知权限被拒绝', 'error');
        }
        
        updateNotifyButton();
    });
}

function disableNotifications() {
    notificationPermission = false;
    localStorage.setItem('notificationEnabled', 'false');
    showToast('通知已关闭', 'success');
    updateNotifyButton();
}

function updateNotifyButton() {
    const notifyBtn = document.getElementById('notify-btn');
    if (!notifyBtn) return;
    
    if (notificationPermission) {
        notifyBtn.textContent = '🔔';
        notifyBtn.title = '通知已开启，点击关闭';
    } else {
        notifyBtn.textContent = '🔕';
        notifyBtn.title = '点击开启复习提醒';
    }
}

function showTestNotification() {
    if (!notificationPermission) return;
    
    const notification = new Notification('📚 面试题题库管理', {
        body: '通知已开启，到期时会提醒您复习！',
        icon: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"%3E%3Ctext y=".9em" font-size="90"%3E📚%3C/text%3E%3C/svg%3E'
    });
    
    notification.onclick = () => {
        window.focus();
        notification.close();
    };
}

function scheduleNotification(nextReviewDate) {
    if (!notificationPermission) return;
    
    const reviewTime = new Date(nextReviewDate).getTime();
    const now = Date.now();
    const delay = reviewTime - now;
    
    if (delay > 0 && delay < 24 * 60 * 60 * 1000) {
        setTimeout(() => {
            checkNotificationStatus();
            if (notificationPermission) {
                showReviewNotification();
            }
        }, delay);
    }
}

function showReviewNotification() {
    if (!notificationPermission) return;
    
    const notification = new Notification('📖 复习提醒', {
        body: '您有题目需要复习了！',
        icon: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"%3E%3Ctext y=".9em" font-size="90"%3E📖%3C/text%3E%3C/svg%3E'
    });
    
    notification.onclick = () => {
        window.focus();
        notification.close();
        
        const reviewTab = document.querySelector('.tab-btn[data-tab="review"]');
        if (reviewTab) reviewTab.click();
    };
}

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    
    toast.textContent = message;
    toast.className = `toast ${type} show`;
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}
