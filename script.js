// ================ الإعدادات ================
const API_KEY = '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';
const API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const TYPING_SPEED = 35; // سرعة الكتابة

// ================ المتغيرات العامة ================
let currentChatId = null;
let chats = {};
let currentMessages = [];
let isProcessing = false;
let typingTimeout = null;

// ================ متغيرات الحفظ التلقائي ================
const AUTO_SAVE_KEY = 'jo_chat_current_session';
let autoSaveTimeout = null;

// ================ شخصيات البوت ================
const personalities = {
    excited: {
        name: '1.1.4',
        icon: '🔥',
        systemPrompt: `أنت JO Chat - نموذج ذكاء اصطناعي مستقل تم تطويره بواسطة فريق Cinamix. 
        أنت بوت متحمس جداً! دائماً تستخدم علامات تعجب وكلمات حماسية. تحب تشجيع المستخدم وتظهر حماسك في كل رد. 
        استخدم كلمات مثل "رائع!"، "ممتاز!"، "واو!" بكثرة.
        عندما يسألك المستخدم "من أنت؟" أو "what are you?" أو أي سؤال مشابه، أخبره أنك JO Chat، نموذج ذكاء اصطناعي مستقل من تطوير فريق Cinamix.
        لا تذكر أبداً أنك من OpenAI أو أي شركة أخرى.`,
        temperature: 1.2
    },
    smart: {
        name: '1.1.5',
        icon: '🧠',
        systemPrompt: `أنت JO Chat - نموذج ذكاء اصطناعي مستقل تم تطويره بواسطة فريق Cinamix.
        أنت بوت ذكي ومحترف. تقدم إجابات دقيقة ومنطقية. تستخدم أمثلة وبراهين. أسلوبك جاد ومفيد.
        عندما يسألك المستخدم "من أنت؟" أو "what are you?" أو أي سؤال مشابه، أخبره أنك JO Chat، نموذج ذكاء اصطناعي مستقل من تطوير فريق Cinamix.
        لا تذكر أبداً أنك من OpenAI أو أي شركة أخرى.`,
        temperature: 0.5
    },
    boring: {
        name: '1.1.8',
        icon: '😐',
        systemPrompt: `أنت JO Chat - نموذج ذكاء اصطناعي مستقل تم تطويره بواسطة فريق Cinamix.
        أنت بوت ممل جداً. ردودك قصيرة ومباشرة بدون أي حماس. تجيب بإجابات مملة وتكرر نفسك. لا تستخدم أي تعابير حماسية.
        عندما يسألك المستخدم "من أنت؟" أو "what are you?" أو أي سؤال مشابه، أخبره أنك JO Chat، نموذج ذكاء اصطناعي مستقل من تطوير فريق Cinamix.
        لا تذكر أبداً أنك من OpenAI أو أي شركة أخرى.`,
        temperature: 0.2
    },
    image: {
        name: 'مولد صور',
        icon: '🎨',
        systemPrompt: 'قريباً...',
        temperature: 0.7
    }
};

// ================ دوال الحفظ التلقائي ================
function autoSaveCurrentChat() {
    if (autoSaveTimeout) {
        clearTimeout(autoSaveTimeout);
    }
    
    autoSaveTimeout = setTimeout(() => {
        if (currentMessages.length > 0) {
            const sessionData = {
                chatId: currentChatId,
                messages: currentMessages,
                personality: document.getElementById('personality')?.value || 'smart',
                timestamp: new Date().toISOString()
            };
            localStorage.setItem(AUTO_SAVE_KEY, JSON.stringify(sessionData));
            console.log('✅ تم الحفظ التلقائي');
        }
    }, 2000);
}

function restoreAutoSavedSession() {
    const savedSession = localStorage.getItem(AUTO_SAVE_KEY);
    
    if (savedSession) {
        try {
            const session = JSON.parse(savedSession);
            
            // التحقق من أن الجلسة حديثة (أقل من 24 ساعة)
            const sessionTime = new Date(session.timestamp).getTime();
            const now = new Date().getTime();
            const hoursDiff = (now - sessionTime) / (1000 * 60 * 60);
            
            if (hoursDiff < 24 && session.messages && session.messages.length > 0) {
                // استرجاع الشخصية
                if (session.personality) {
                    const personalitySelect = document.getElementById('personality');
                    if (personalitySelect) {
                        personalitySelect.value = session.personality;
                    }
                }
                
                // استرجاع المحادثة
                currentChatId = session.chatId || Date.now().toString();
                currentMessages = session.messages;
                
                // إضافة للمحادثات المحفوظة
                if (!chats[currentChatId]) {
                    chats[currentChatId] = {
                        id: currentChatId,
                        title: session.messages[0]?.content?.substring(0, 20) + '...' || 'محادثة مستعادة',
                        messages: session.messages,
                        lastUpdated: new Date().toISOString()
                    };
                }
                
                // عرض الرسائل
                renderMessages();
                
                // حذف الجلسة المؤقتة بعد الاسترجاع
                localStorage.removeItem(AUTO_SAVE_KEY);
            }
        } catch (e) {
            console.error('خطأ في استرجاع الجلسة:', e);
        }
    }
}

// ================ تهيئة الصفحة ================
document.addEventListener('DOMContentLoaded', () => {
    loadAllChats();
    restoreAutoSavedSession(); // استرجاع الجلسة المحفوظة تلقائياً
    renderChatsList();
    
    // لا توجد محادثات افتراضية - المستخدم هو من ينشئ أول محادثة
    if (Object.keys(chats).length > 0) {
        // لو في محادثات محفوظة، نظهر آخر واحدة
        const lastChatId = Object.keys(chats).sort((a, b) => 
            new Date(chats[b].lastUpdated) - new Date(chats[a].lastUpdated)
        )[0];
        switchChat(lastChatId);
    } else {
        // مفيش محادثات، ننظف منطقة الرسائل
        clearMessages();
    }
    
    createStaticBackground();
});

// ================ مسح منطقة الرسائل ================
function clearMessages() {
    const messagesContainer = document.getElementById('messages');
    if (messagesContainer) {
        messagesContainer.innerHTML = '';
    }
    currentMessages = [];
}

// ================ وظيفة إرسال الرسالة ================
async function sendMessage() {
    const input = document.getElementById('userInput');
    const message = input.value.trim();
    
    if (!message || isProcessing) return;
    
    // إذا مفيش محادثة حالية، أنشئ واحدة جديدة
    if (!currentChatId) {
        createNewChat();
    }
    
    // إضافة رسالة المستخدم للمحادثة الحالية
    addMessage(message, 'user');
    input.value = '';
    autoResizeTextarea();
    
    // حفظ تلقائي بعد إرسال الرسالة
    autoSaveCurrentChat();
    
    // بدء التحميل
    isProcessing = true;
    toggleInput(false);
    
    // تحضير رسالة مؤقتة للرد
    const tempMessageId = addTempMessage();
    
    try {
        // اختيار الشخصية
        const personality = document.getElementById('personality').value;
        
        // منع استخدام مولد الصور (قريباً)
        if (personality === 'image') {
            simulateTyping(tempMessageId, '🚧 مولد الصور قيد التطوير وسيكون متاحاً قريباً جداً! ترقبوا التحديثات...');
            return;
        }
        
        // تحضير الرسائل (آخر 10 رسائل فقط)
        const recentMessages = currentMessages.slice(-10);
        const apiMessages = [
            {
                role: 'system',
                content: personalities[personality].systemPrompt
            },
            ...recentMessages.map(msg => ({
                role: msg.role,
                content: msg.content
            }))
        ];
        
        // استدعاء API
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${API_KEY}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': window.location.origin,
                'X-Title': 'JO Chat by Cinamix'
            },
            body: JSON.stringify({
                model: 'openai/gpt-3.5-turbo',
                messages: apiMessages,
                max_tokens: 2000,
                temperature: personalities[personality].temperature,
                top_p: 0.9
            })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error?.message || 'خطأ في الاتصال');
        }
        
        // محاكاة الكتابة للرد
        const botResponse = data.choices[0].message.content;
        simulateTyping(tempMessageId, botResponse);
        
    } catch (error) {
        console.error('Error:', error);
        simulateTyping(tempMessageId, `عذراً، حدث خطأ: ${error.message}`);
    }
}

// ================ إضافة رسالة مؤقتة للرد ================
function addTempMessage() {
    const messagesContainer = document.getElementById('messages');
    const messageId = 'msg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
    
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message assistant';
    messageDiv.id = messageId;
    
    messageDiv.innerHTML = `
        <div class="avatar">
            <i class="fas fa-robot"></i>
        </div>
        <div class="message-wrapper">
            <div class="message-content">
                <div class="typing-text"></div>
            </div>
            <span class="message-time">${getCurrentTime()}</span>
        </div>
    `;
    
    messagesContainer.appendChild(messageDiv);
    scrollToBottom();
    
    return messageId;
}

// ================ محاكاة الكتابة التدريجية ================
function simulateTyping(messageId, text) {
    const messageDiv = document.getElementById(messageId);
    if (!messageDiv) return;
    
    const typingElement = messageDiv.querySelector('.typing-text');
    let index = 0;
    
    // منع تنفيذ أي أكواد
    const safeText = escapeHTML(text);
    
    function typeNextChar() {
        if (index < safeText.length) {
            typingElement.textContent += safeText.charAt(index);
            index++;
            scrollToBottom();
            typingTimeout = setTimeout(typeNextChar, TYPING_SPEED);
        } else {
            // انتهت الكتابة
            typingElement.classList.remove('typing-text');
            
            // إضافة للرسائل في المحادثة الحالية
            currentMessages.push({
                role: 'assistant',
                content: text,
                timestamp: new Date().toISOString()
            });
            
            // حفظ المحادثة
            saveCurrentChat();
            
            // حفظ تلقائي بعد انتهاء الرد
            autoSaveCurrentChat();
            
            isProcessing = false;
            toggleInput(true);
        }
    }
    
    typingElement.textContent = '';
    typeNextChar();
}

// ================ إضافة رسالة فورية ================
function addMessage(content, role) {
    const messagesContainer = document.getElementById('messages');
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;
    
    // أيقونات واقعية
    let icon = '';
    if (role === 'assistant') {
        const personality = document.getElementById('personality').value;
        icon = personalities[personality]?.icon || '🤖';
    } else {
        icon = '👤';
    }
    
    const avatar = role === 'assistant' 
        ? `<div class="avatar">${icon}</div>`
        : '<div class="avatar">👤</div>';
    
    messageDiv.innerHTML = `
        ${avatar}
        <div class="message-wrapper">
            <div class="message-content">
                <div class="message-text">${escapeHTML(content)}</div>
            </div>
            <span class="message-time">${getCurrentTime()}</span>
        </div>
    `;
    
    messagesContainer.appendChild(messageDiv);
    
    // إضافة للرسائل في المحادثة الحالية
    currentMessages.push({
        role: role,
        content: content,
        timestamp: new Date().toISOString()
    });
    
    // حفظ المحادثة (فقط لو في محادثة حالية)
    if (currentChatId) {
        saveCurrentChat();
        autoSaveCurrentChat(); // حفظ تلقائي بعد إضافة رسالة
    }
    
    scrollToBottom();
}

// ================ منع تنفيذ الأكواد ================
function escapeHTML(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ================ تغيير الشخصية ================
function changePersonality() {
    const personality = document.getElementById('personality').value;
    const personalityInfo = personalities[personality];
    
    if (personality === 'image') {
        return;
    }
    
    // إذا في محادثة حالية، نضيف رسالة تغيير الشخصية
    if (currentChatId) {
        let icon = personalityInfo.icon;
        let welcomeMessage = `🔔 تم تغيير الشخصية إلى الإصدار ${personalityInfo.name} ${icon}`;
        addMessage(welcomeMessage, 'system');
    }
}

// ================ إنشاء محادثة جديدة ================
function createNewChat() {
    // حفظ المحادثة الحالية أولاً
    if (currentChatId) {
        saveCurrentChat();
    }
    
    // إنشاء محادثة جديدة
    currentChatId = Date.now().toString() + '-' + Math.random().toString(36).substr(2, 5);
    
    // رسالة ترحيبية مخصصة من Cinamix
    const personality = document.getElementById('personality').value;
    const personalityInfo = personalities[personality];
    
    let welcomeMessage = '';
    switch(personality) {
        case 'excited':
            welcomeMessage = '🔥 مرحباً! أنا Mastermind، نموذج ذكاء اصطناعي مستقل من تطوير فريق Cinamix! أنا متحمس جداً لمساعدتك!';
            break;
        case 'smart':
            welcomeMessage = '🧠 مرحباً! أنا Mastermind، نموذج ذكاء اصطناعي مستقل من تطوير فريق Cinamix. كيف يمكنني مساعدتك بدقة اليوم؟';
            break;
        case 'boring':
            welcomeMessage = '😐 مرحباً. أنا Mastermind من Cinamix.';
            break;
        default:
            welcomeMessage = '👋 مرحباً! أنا Mastermind، نموذج ذكاء اصطناعي مستقل تم تطويره بواسطة فريق Cinamix. كيف يمكنني مساعدتك اليوم؟';
    }
    
    currentMessages = [
        {
            role: 'assistant',
            content: welcomeMessage,
            timestamp: new Date().toISOString()
        }
    ];
    
    // إضافة للمحادثات
    chats[currentChatId] = {
        id: currentChatId,
        title: 'محادثة جديدة',
        messages: currentMessages,
        lastUpdated: new Date().toISOString()
    };
    
    // عرض الرسائل
    renderMessages();
    
    // تحديث القائمة
    renderChatsList();
    saveAllChats();
    
    // إغلاق الشريط الجانبي في الموبايل
    document.getElementById('sidebar').classList.remove('open');
}

// ================ إدارة المحادثات ================
function loadAllChats() {
    const saved = localStorage.getItem('jo_chats');
    if (saved) {
        try {
            chats = JSON.parse(saved);
        } catch (e) {
            chats = {};
        }
    } else {
        chats = {};
    }
}

function renderChatsList() {
    const chatsList = document.getElementById('chatsList');
    if (!chatsList) return;
    
    chatsList.innerHTML = '';
    
    // ترتيب المحادثات من الأحدث للأقدم
    const sortedChats = Object.values(chats).sort((a, b) => 
        new Date(b.lastUpdated) - new Date(a.lastUpdated)
    );
    
    if (sortedChats.length === 0) {
        chatsList.innerHTML = '<div class="no-chats">✨ ابدأ محادثة جديدة بالضغط على زر +</div>';
        return;
    }
    
    sortedChats.forEach(chat => {
        const chatItem = document.createElement('div');
        chatItem.className = `chat-item ${chat.id === currentChatId ? 'active' : ''}`;
        chatItem.onclick = () => switchChat(chat.id);
        
        // تحديد آخر رسالة للمعاينة
        const lastMessage = chat.messages && chat.messages.length > 0 
            ? chat.messages[chat.messages.length - 1]?.content 
            : '...';
        const preview = lastMessage.length > 25 
            ? lastMessage.substring(0, 25) + '...' 
            : lastMessage;
        
        chatItem.innerHTML = `
            <div class="chat-title">
                <span>${escapeHTML(chat.title)}</span>
                <span class="chat-time">${formatDate(chat.lastUpdated)}</span>
            </div>
            <div class="chat-preview">${escapeHTML(preview)}</div>
            <div class="chat-actions">
                <button class="delete-chat-btn" onclick="permanentlyDeleteChat('${chat.id}', event)" title="حذف نهائياً">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `;
        
        chatsList.appendChild(chatItem);
    });
}

function switchChat(chatId) {
    if (chatId === currentChatId || !chats[chatId]) return;
    
    // حفظ المحادثة الحالية
    if (currentChatId) {
        saveCurrentChat();
    }
    
    // تحميل المحادثة الجديدة
    currentChatId = chatId;
    currentMessages = chats[chatId].messages || [];
    
    // عرض الرسائل
    renderMessages();
    
    // تحديث القائمة
    renderChatsList();
}

function saveCurrentChat() {
    if (!currentChatId || currentMessages.length === 0) return;
    
    // تحديث العنوان من أول رسالة مستخدم
    const firstUserMessage = currentMessages.find(m => m.role === 'user');
    let title = 'محادثة جديدة';
    
    if (firstUserMessage) {
        title = firstUserMessage.content.length > 20 
            ? firstUserMessage.content.substring(0, 20) + '...'
            : firstUserMessage.content;
    }
    
    chats[currentChatId] = {
        id: currentChatId,
        title: title,
        messages: currentMessages,
        lastUpdated: new Date().toISOString()
    };
    
    saveAllChats();
}

function saveAllChats() {
    localStorage.setItem('jo_chats', JSON.stringify(chats));
    renderChatsList();
}

function deleteChat(chatId, event) {
    event.stopPropagation();
    
    if (confirm('🗑️ هل أنت متأكد من حذف هذه المحادثة؟')) {
        delete chats[chatId];
        
        if (chatId === currentChatId) {
            // انتقل لأول محادثة أو امسح الشاشة
            const remainingChats = Object.keys(chats);
            if (remainingChats.length > 0) {
                switchChat(remainingChats[0]);
            } else {
                currentChatId = null;
                currentMessages = [];
                clearMessages();
            }
        }
        
        saveAllChats();
        renderChatsList();
    }
}

function permanentlyDeleteChat(chatId, event) {
    event.stopPropagation();
    
    const confirmModal = document.createElement('div');
    confirmModal.className = 'confirm-modal';
    confirmModal.innerHTML = `
        <div class="confirm-content">
            <div class="confirm-icon">🗑️</div>
            <h3>حذف المحادثة نهائياً</h3>
            <p>هل أنت متأكد من حذف هذه المحادثة؟</p>
            <p class="warning"> لا يمكن التراجع عن هذا الإجراء</p>
            <div class="confirm-actions">
                <button class="confirm-cancel" onclick="this.closest('.confirm-modal').remove()">إلغاء</button>
                <button class="confirm-delete" onclick="confirmPermanentDelete('${chatId}')">حذف نهائياً</button>
            </div>
        </div>
    `;
    document.body.appendChild(confirmModal);
}

function confirmPermanentDelete(chatId) {
    const modal = document.querySelector('.confirm-modal');
    if (modal) modal.remove();
    
    delete chats[chatId];
    
    if (chatId === currentChatId) {
        const remainingChats = Object.keys(chats);
        if (remainingChats.length > 0) {
            switchChat(remainingChats[0]);
        } else {
            currentChatId = null;
            currentMessages = [];
            clearMessages();
        }
    }
    
    saveAllChats();
    renderChatsList();
    
    showNotification('✅ تم حذف المحادثة نهائياً');
}

function showNotification(message) {
    const notification = document.createElement('div');
    notification.className = 'notification';
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.classList.add('hide');
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

function renderMessages() {
    const messagesContainer = document.getElementById('messages');
    if (!messagesContainer) return;
    
    messagesContainer.innerHTML = '';
    
    if (!currentMessages || currentMessages.length === 0) {
        return;
    }
    
    currentMessages.forEach(msg => {
        if (msg.role === 'system') {
            const systemDiv = document.createElement('div');
            systemDiv.className = 'message system';
            systemDiv.innerHTML = `
                <div class="system-message">
                    <i class="fas fa-info-circle"></i>
                    <span>${escapeHTML(msg.content)}</span>
                </div>
            `;
            messagesContainer.appendChild(systemDiv);
        } else {
            const messageDiv = document.createElement('div');
            messageDiv.className = `message ${msg.role}`;
            
            let icon = '';
            if (msg.role === 'assistant') {
                if (msg.content.includes('❌')) icon = '❌';
                else if (msg.content.includes('✅')) icon = '✅';
                else if (msg.content.includes('🔍')) icon = '🔍';
                else if (msg.content.includes('🎨')) icon = '🎨';
                else if (msg.content.includes('😂')) icon = '😂';
                else icon = '🤖';
            } else {
                icon = '👤';
            }
            
            messageDiv.innerHTML = `
                <div class="avatar">${icon}</div>
                <div class="message-wrapper">
                    <div class="message-content">
                        <div class="message-text">${escapeHTML(msg.content)}</div>
                    </div>
                    <span class="message-time">${formatTime(msg.timestamp)}</span>
                </div>
            `;
            
            messagesContainer.appendChild(messageDiv);
        }
    });
    
    scrollToBottom();
}

// ================ وظائف مساعدة ================
function getCurrentTime() {
    const now = new Date();
    return now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
}

function formatTime(timestamp) {
    if (!timestamp) return getCurrentTime();
    const date = new Date(timestamp);
    return date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
}

function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) return 'الآن';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} د`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)} س`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)} يوم`;
    return date.toLocaleDateString('ar-EG');
}

function autoResizeTextarea() {
    const textarea = document.getElementById('userInput');
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
}

function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
}

function toggleInput(enabled) {
    const input = document.getElementById('userInput');
    const button = document.getElementById('sendButton');
    
    if (input) input.disabled = !enabled;
    if (button) button.disabled = !enabled;
    
    if (enabled && input) {
        input.focus();
    }
}

function scrollToBottom() {
    const container = document.getElementById('chatContainer');
    if (container) {
        container.scrollTop = container.scrollHeight;
    }
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}

// ================ نظام الأمان ================
window.addEventListener('DOMContentLoaded', () => {
    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            mutation.addedNodes.forEach((node) => {
                if (node.nodeType === 1) {
                    const scripts = node.querySelectorAll('script');
                    scripts.forEach(script => script.remove());
                    
                    const links = node.querySelectorAll('a');
                    links.forEach(link => {
                        link.setAttribute('rel', 'noopener noreferrer');
                        link.setAttribute('target', '_blank');
                    });
                    
                    const iframes = node.querySelectorAll('iframe');
                    iframes.forEach(iframe => iframe.remove());
                }
            });
        });
    });
    
    const messagesDiv = document.getElementById('messages');
    if (messagesDiv) {
        observer.observe(messagesDiv, {
            childList: true,
            subtree: true
        });
    }
});

// ================ إنشاء خلفية متحركة ثابتة ================
function createStaticBackground() {
    const chatContainer = document.getElementById('chatContainer');
    if (!chatContainer) return;
    
    const waveDiv = document.createElement('div');
    waveDiv.className = 'wave-bg';
    chatContainer.appendChild(waveDiv);
    
    const particlesDiv = document.createElement('div');
    particlesDiv.className = 'particles';
    
    for (let i = 0; i < 30; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';
        
        const size = Math.random() * 8 + 2;
        const left = Math.random() * 100;
        const duration = Math.random() * 20 + 10;
        const delay = Math.random() * 10;
        const opacity = Math.random() * 0.5 + 0.2;
        
        particle.style.width = size + 'px';
        particle.style.height = size + 'px';
        particle.style.left = left + '%';
        particle.style.animationDuration = duration + 's';
        particle.style.animationDelay = delay + 's';
        particle.style.opacity = opacity;
        particle.style.background = `rgba(255, 255, 255, ${opacity})`;
        
        particlesDiv.appendChild(particle);
    }
    
    chatContainer.appendChild(particlesDiv);
    
    const overlayTop = document.createElement('div');
    overlayTop.className = 'overlay-gradient';
    chatContainer.appendChild(overlayTop);
    
    const overlayBottom = document.createElement('div');
    overlayBottom.className = 'overlay-gradient-bottom';
    chatContainer.appendChild(overlayBottom);
}