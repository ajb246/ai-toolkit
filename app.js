console.log("Professional Identity System Initializing...");
const APP_STATE = {
    data: {
        config: null,
        tools: null,
        resources: null
    },
    adminMode: false
};
// --- DATA LOADING ---
async function loadData() {
    try {
        // Use relative paths with cache busting to prevent stale 404s
        const t = Date.now();
        const [config, tools, resources] = await Promise.all([
            fetchSafe(`config.json?t=${t}`),
            fetchSafe(`tools.json?t=${t}`),
            fetchSafe(`resources.json?t=${t}`)
        ]);
        APP_STATE.data = { config, tools, resources };
        // Remove loading screen
        const loading = document.getElementById('loading-state');
        if (loading) loading.style.display = 'none';
        renderApp();
    } catch (e) {
        console.error("Critical Error:", e);
        const app = document.getElementById('app');
        // Elegant error UI
        app.innerHTML = `
            <div style="height: 100vh; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; color: #e0e0e0;">
                <h2 style="color: #ff6b6b; margin-bottom: 1rem;">System Initialization Failed</h2>
                <p>Unable to load Tool Kit data.</p>
                <div style="margin-top: 2rem; font-size: 0.9rem; color: #aaa;">
                    Error: ${e.message}
                </div>
            </div>
        `;
    }
}
async function fetchSafe(url) {
    const response = await fetch(url);
    if (!response.ok) {
        const err = new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
        err.url = url;
        throw err;
    }
    return response.json();
}
// --- RENDERING ---
function renderApp() {
    const { config, tools, resources } = APP_STATE.data;
    if (!config || !tools || !resources) return;

    // Render Hero
    const hero = document.getElementById('hero');
    hero.innerHTML = `
        <h1>${config.title}</h1>
        <h2>${config.hero_text}</h2>
        <p class="positioning">${config.sub_text}</p>
        <div style="margin-top: 2rem;">
            <a href="${config.contact_link}" class="cta-button">Contact Owner</a>
        </div>
    `;

    // Render Tools
    const toolsSection = document.getElementById('tools');
    toolsSection.innerHTML = `
        <h3>AI Tools Dictionary</h3>
        ${tools.categories.map(category => `
            <div class="category-block" style="margin-bottom: 3rem;">
                <h4 style="color: #3b82f6; border-bottom: 1px solid #333; padding-bottom: 0.5rem; margin-bottom: 1.5rem;">${category.name}</h4>
                <div class="services-grid">
                    ${category.tools.map(tool => `
                        <div class="service-card">
                            <h4>${tool.name}</h4>
                            <p>${tool.description}</p>
                            <div style="margin-top: 1rem;">
                                ${tool.tags.map(tag => `<span class="skill-tag">${tag}</span>`).join('')}
                            </div>
                            <a href="${tool.link}" target="_blank" style="display: block; margin-top: 1rem; color: #3b82f6; text-decoration: none;">Visit Tool &rarr;</a>
                        </div>
                    `).join('')}
                </div>
            </div>
        `).join('')}
    `;

    // Render Resources
    const resourcesSection = document.getElementById('resources');
    resourcesSection.innerHTML = `
        <h3>Learning Resources</h3>
        <div class="portfolio-grid">
            ${resources.resources.map(res => `
                <div class="project-card">
                    <div class="project-header">
                        <h4>${res.title}</h4>
                        <span class="timestamp">${res.type}</span>
                    </div>
                    <div class="project-body">
                        <p>${res.description}</p>
                        <a href="${res.link}" target="_blank" class="secondary-button" style="margin-left: 0;">Open Resource</a>
                    </div>
                </div>
            `).join('')}
        </div>
    `;

    setupAdminToggle();
}
function setupAdminToggle() {
    const trigger = document.getElementById('manage-identity-btn');
    const panel = document.getElementById('admin-panel');
    const closeBtn = document.getElementById('close-admin');
    if (trigger.dataset.hasListener) return;
    trigger.addEventListener('click', () => {
        panel.classList.toggle('hidden');
    });
    closeBtn.addEventListener('click', () => {
        panel.classList.add('hidden');
    });
    trigger.dataset.hasListener = 'true';
}
// --- ADMIN & API CLIENTS ---
class GitHubClient {
    constructor(token) {
        this.token = token;
        this.owner = localStorage.getItem('gh_owner');
        this.repo = localStorage.getItem('gh_repo');
        this.branch = 'main';
    }
    async getFile(path) {
        if (!this.owner || !this.repo) throw new Error("Repository settings missing");
        const url = `https://api.github.com/repos/${this.owner}/${this.repo}/contents/${path}`;
        const response = await fetch(url, {
            headers: {
                'Authorization': `Bearer ${this.token}`,
                'Accept': 'application/vnd.github.v3+json'
            }
        });
        if (!response.ok) throw new Error(`Failed to fetch ${path} from GitHub API`);
        return await response.json();
    }
    async updateFile(path, content, message, sha) {
        if (!this.owner || !this.repo) throw new Error("Repository settings missing");
        const url = `https://api.github.com/repos/${this.owner}/${this.repo}/contents/${path}`;
        const payload = {
            message: message,
            content: btoa(unescape(encodeURIComponent(JSON.stringify(content, null, 2)))),
            sha: sha,
            branch: this.branch
        };
        const response = await fetch(url, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${this.token}`,
                'Content-Type': 'application/json',
                'Accept': 'application/vnd.github.v3+json'
            },
            body: JSON.stringify(payload)
        });
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.message || `Failed to update ${path}`);
        }
        return await response.json();
    }
}
class OpenAIClient {
    constructor(apiKey) {
        this.apiKey = apiKey;
        this.endpoint = 'https://api.openai.com/v1/chat/completions';
    }
    async chat(messages, systemPrompt) {
        if (!this.apiKey) throw new Error("OpenAI Key not found");
        const payload = {
            model: "gpt-4o",
            messages: [
                { role: "system", content: systemPrompt },
                ...messages
            ],
            response_format: { type: "json_object" }
        };
        try {
            const response = await fetch(this.endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.apiKey}`
                },
                body: JSON.stringify(payload)
            });
            if (!response.ok) {
                const err = await response.json();
                throw new Error(err.error?.message || "OpenAI API Error");
            }
            const data = await response.json();
            return JSON.parse(data.choices[0].message.content);
        } catch (error) {
            console.error("OpenAI Call Failed:", error);
            throw error;
        }
    }
}
// --- APP INITIALIZATION ---
// --- APP INITIALIZATION ---

const SYSTEM_PROMPT = `
You are the Manager of the "AI Tool Kit".
Your goal is to maintain a curated repository of AI tools and resources for the user.
The user will ask you to add, update, or remove tools and resources.

Your output must be a valid JSON object with this structure:
{
  "commit_message": "A concise git commit message describing the changes",
  "updates": {
    "config.json": { ... },
    "tools.json": { "categories": [ { "name": "...", "tools": [ ... ] } ] }, 
    "resources.json": { "resources": [ ... ] }
  },
  "human_message": "A polite response to the user confirming the action."
}

Rules:
1. Maintain a helpful, technical tone.
2. If adding a tool, try to categorize it logically (e.g., "LLMs", "Image Gen", "Coding").
3. Use "updates": {} if no changes are needed.
`;
async function handleChat() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    if (!message) return;
    appendChatMessage("User", message);
    input.value = '';
    const apiKey = localStorage.getItem('openai_key');
    if (!apiKey) {
        appendChatMessage("System", "Error: OpenAI Key not found.");
        return;
    }
    const client = new OpenAIClient(apiKey);
    const contextMessage = {
        role: "user",
        content: `Current Data State: ${JSON.stringify(APP_STATE.data)}\n\nUser Request: ${message}`
    };
    try {
        appendChatMessage("AI", "Thinking...");
        const result = await client.chat([contextMessage], SYSTEM_PROMPT);
        const history = document.getElementById('chat-history');
        if (history.lastElementChild.textContent.includes("Thinking...")) {
            history.lastElementChild.remove();
        }
        appendChatMessage("AI", result.human_message);
        if (Object.keys(result.updates).length > 0) {
            APP_STATE.pendingUpdates = result;
            renderDiff(result);
        }
    } catch (e) {
        const history = document.getElementById('chat-history');
        if (history.lastElementChild.textContent.includes("Thinking...")) {
            history.lastElementChild.remove();
        }
        appendChatMessage("System", `Error: ${e.message}`);
    }
}
function appendChatMessage(role, text) {
    const history = document.getElementById('chat-history');
    const msgDiv = document.createElement('div');
    msgDiv.className = `chat-message ${role.toLowerCase()}`;
    msgDiv.innerHTML = `<strong>${role}:</strong> ${text}`;
    history.appendChild(msgDiv);
    history.scrollTop = history.scrollHeight;
}
function renderDiff(result) {
    const viewer = document.getElementById('diff-viewer');
    viewer.innerHTML = `
        <h4>Proposed Updates</h4>
        <pre>${JSON.stringify(result.updates, null, 2)}</pre>
        <p><strong>Commit Message:</strong> ${result.commit_message}</p>
    `;
    const commitBtn = document.getElementById('commit-btn');
    commitBtn.disabled = false;
    commitBtn.onclick = () => executeCommit(result);
}
async function executeCommit(result) {
    const commitBtn = document.getElementById('commit-btn');
    commitBtn.disabled = true;
    commitBtn.textContent = "Committing...";
    const token = localStorage.getItem('gh_token');
    if (!token) {
        alert("GitHub Token not found.");
        commitBtn.disabled = false;
        return;
    }
    const ghClient = new GitHubClient(token);
    try {
        const filesToUpdate = Object.keys(result.updates);
        for (const filename of filesToUpdate) {
            // Files are in root now based on user feedback
            const path = filename;
            const newContent = result.updates[filename];
            if (Object.keys(newContent).length === 0) continue;
            appendChatMessage("System", `Fetching SHA for ${filename}...`);
            const currentFileRequest = await ghClient.getFile(path);
            const currentContentStr = atob(currentFileRequest.content);
            const currentContent = JSON.parse(decodeURIComponent(escape(currentContentStr)));
            let finalContent = { ...currentContent, ...newContent };
            appendChatMessage("System", `Updating ${filename}...`);
            await ghClient.updateFile(path, finalContent, result.commit_message, currentFileRequest.sha);
        }
        appendChatMessage("System", "Committed! Redeploying...");
        alert("Updates committed! GitHub Pages will rebuild shortly.");
        await loadData(); // Reload local state
    } catch (e) {
        console.error(e);
        appendChatMessage("System", `Commit Failed: ${e.message}`);
        alert(`Commit Failed: ${e.message}`);
    } finally {
        commitBtn.disabled = false;
        commitBtn.textContent = "Commit Changes";
        APP_STATE.pendingUpdates = null;
        document.getElementById('diff-viewer').innerHTML = '';
    }
}
function loadSettings() {
    const ghToken = localStorage.getItem('gh_token');
    const openaiKey = localStorage.getItem('openai_key');
    const ghOwner = localStorage.getItem('gh_owner');
    const ghRepo = localStorage.getItem('gh_repo');
    if (ghToken) {
        document.getElementById('github-token').value = ghToken;
        APP_STATE.adminMode = true;
    }
    if (openaiKey) document.getElementById('openai-key').value = openaiKey;
    if (ghOwner) document.getElementById('github-owner').value = ghOwner;
    if (ghRepo) document.getElementById('github-repo').value = ghRepo;
}
function saveSettings() {
    const ghToken = document.getElementById('github-token').value.trim();
    const openaiKey = document.getElementById('openai-key').value.trim();
    const ghOwner = document.getElementById('github-owner').value.trim();
    const ghRepo = document.getElementById('github-repo').value.trim();
    if (ghToken) localStorage.setItem('gh_token', ghToken);
    if (openaiKey) localStorage.setItem('openai_key', openaiKey);
    if (ghOwner) localStorage.setItem('gh_owner', ghOwner);
    if (ghRepo) localStorage.setItem('gh_repo', ghRepo);
    alert('Settings saved!');
    document.getElementById('settings-modal').classList.add('hidden');
    loadSettings();
}
function setupSettingsToggle() {
    const openBtn = document.getElementById('open-settings');
    const modal = document.getElementById('settings-modal');
    openBtn.addEventListener('click', () => {
        modal.classList.remove('hidden');
    });
    // Close on click outside (optional)
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
    });
}
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    loadSettings();
    setupSettingsToggle();
    document.getElementById('save-settings').addEventListener('click', saveSettings);
    document.getElementById('send-chat').addEventListener('click', handleChat);
});