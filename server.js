const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const crypto = require('crypto');

const app = express();
const PORT = 3000;

const db = new sqlite3.Database('urls.db');

db.serialize(() => {
    db.run(`
        CREATE TABLE IF NOT EXISTS urls (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            original_url TEXT NOT NULL,
            short_code TEXT UNIQUE NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

function generateShortCode() {
    return crypto.randomBytes(4).toString('hex');
}

app.get('/', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Сервис сокращения URL</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    max-width: 600px;
                    margin: 50px auto;
                    padding: 20px;
                    background: #f5f5f5;
                }
                .container {
                    background: white;
                    padding: 30px;
                    border-radius: 10px;
                    box-shadow: 0 2px 10px rgba(0,0,0,0.1);
                }
                h1 {
                    color: #333;
                    text-align: center;
                    margin-bottom: 30px;
                }
                .form-group {
                    margin-bottom: 20px;
                }
                label {
                    display: block;
                    margin-bottom: 5px;
                    font-weight: bold;
                }
                input[type="url"] {
                    width: 100%;
                    padding: 12px;
                    border: 2px solid #ddd;
                    border-radius: 5px;
                    font-size: 16px;
                    box-sizing: border-box;
                }
                button {
                    background: #007bff;
                    color: white;
                    padding: 12px 30px;
                    border: none;
                    border-radius: 5px;
                    font-size: 16px;
                    cursor: pointer;
                    width: 100%;
                }
                button:hover {
                    background: #0056b3;
                }
                .result {
                    margin-top: 20px;
                    padding: 15px;
                    background: #d4edda;
                    border-radius: 5px;
                    display: none;
                }
                .short-url {
                    font-weight: bold;
                    color: #155724;
                    word-break: break-all;
                }
                .short-url a {
                    color: #155724;
                    text-decoration: none;
                }
                .short-url a:hover {
                    text-decoration: underline;
                }
                .error {
                    margin-top: 20px;
                    padding: 15px;
                    background: #f8d7da;
                    border-radius: 5px;
                    display: none;
                    color: #721c24;
                }
            </style>
        </head>
        <body>
            <div class="container">

                <form id="urlForm">
                    <div class="form-group">
                        <label for="urlInput">Введите URL для сокращения:</label>
                        <input type="url" id="urlInput" placeholder="https://example.com" required>
                    </div>
                    <button type="submit">Сократить URL</button>
                </form>

                <div id="result" class="result">
                    <h3>Ваша короткая ссылка:</h3>
                    <p class="short-url" id="shortUrl"></p>
                    <p><small>Скопируйте ссылку выше и используйте для переадресации</small></p>
                </div>

                <div id="error" class="error">
                    <h3>Ошибка:</h3>
                    <p id="errorMessage"></p>
                </div>
            </div>

            <script>
                document.getElementById('urlForm').addEventListener('submit', async function(e) {
                    e.preventDefault();
                    
                    // Получаем элементы DOM
                    const urlInput = document.getElementById('urlInput');
                    const resultDiv = document.getElementById('result');
                    const errorDiv = document.getElementById('error');
                    const shortUrlElement = document.getElementById('shortUrl');
                    const errorMessageElement = document.getElementById('errorMessage');
                    
                    const originalUrl = urlInput.value;
                    
                    // Сбрасываем предыдущие результаты
                    resultDiv.style.display = 'none';
                    errorDiv.style.display = 'none';
                    
                    try {
                        // Отправляем запрос на сервер
                        const response = await fetch('/create', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/x-www-form-urlencoded',
                            },
                            body: 'url=' + encodeURIComponent(originalUrl)
                        });
                        
                        const responseData = await response.json();
                        
                        if (response.ok) {
                            // Отображаем короткую ссылку
                            displayShortUrl(responseData.short_url);
                        } else {
                            throw new Error(responseData.error);
                        }
                    } catch (error) {
                        displayError(error.message);
                    }
                });

                // Функция для отображения короткой ссылки
                function displayShortUrl(shortUrl) {
                    const shortUrlElement = document.getElementById('shortUrl');
                    const resultDiv = document.getElementById('result');
                    
                    // Создаем HTML для ссылки
                    const linkHtml = '<a href="' + shortUrl + '" target="_blank">' + shortUrl + '</a>';
                    
                    // Устанавливаем HTML в элемент
                    shortUrlElement.innerHTML = linkHtml;
                    
                    // Показываем результат
                    resultDiv.style.display = 'block';
                }

                // Функция для отображения ошибки
                function displayError(message) {
                    const errorMessageElement = document.getElementById('errorMessage');
                    const errorDiv = document.getElementById('error');
                    
                    errorMessageElement.textContent = message;
                    errorDiv.style.display = 'block';
                }
            </script>
        </body>
        </html>
    `);
});

app.post('/create', (req, res) => {
    const originalUrl = req.body.url;

    if (!originalUrl) {
        return res.status(400).json({ error: 'URL обязателен' });
    }

    try {
        new URL(originalUrl);
    } catch (e) {
        return res.status(400).json({ error: 'Некорректный URL' });
    }

    const generateUniqueCode = (attempts = 0) => {
        if (attempts > 5) {
            return res.status(500).json({ error: 'Не удалось сгенерировать уникальный код' });
        }

        const shortCode = generateShortCode();

        db.get('SELECT * FROM urls WHERE short_code = ?', [shortCode], (err, row) => {
            if (err) {
                return res.status(500).json({ error: 'Ошибка базы данных' });
            }

            if (row) {
                generateUniqueCode(attempts + 1);
            } else {
                db.run(
                    'INSERT INTO urls (original_url, short_code) VALUES (?, ?)',
                    [originalUrl, shortCode],
                    function(err) {
                        if (err) {
                            return res.status(500).json({ error: 'Ошибка при сохранении URL' });
                        }

                        const shortUrl = `http://localhost:${PORT}/${shortCode}`;
                        res.json({
                            original_url: originalUrl,
                            short_url: shortUrl,
                            short_code: shortCode
                        });
                    }
                );
            }
        });
    };

    generateUniqueCode();
});

app.get('/create', (req, res) => {
    const originalUrl = req.query.url;

    if (!originalUrl) {
        return res.status(400).json({ error: 'Параметр url обязателен' });
    }

    try {
        new URL(originalUrl);
    } catch (e) {
        return res.status(400).json({ error: 'Некорректный URL' });
    }

    const generateUniqueCode = (attempts = 0) => {
        if (attempts > 5) {
            return res.status(500).json({ error: 'Не удалось сгенерировать уникальный код' });
        }

        const shortCode = generateShortCode();

        db.get('SELECT * FROM urls WHERE short_code = ?', [shortCode], (err, row) => {
            if (err) {
                return res.status(500).json({ error: 'Ошибка базы данных' });
            }

            if (row) {
                generateUniqueCode(attempts + 1);
            } else {
                db.run(
                    'INSERT INTO urls (original_url, short_code) VALUES (?, ?)',
                    [originalUrl, shortCode],
                    function(err) {
                        if (err) {
                            return res.status(500).json({ error: 'Ошибка при сохранении URL' });
                        }

                        const shortUrl = `http://localhost:${PORT}/${shortCode}`;
                        res.json({
                            original_url: originalUrl,
                            short_url: shortUrl,
                            short_code: shortCode
                        });
                    }
                );
            }
        });
    };

    generateUniqueCode();
});

app.get('/:shortCode', (req, res) => {
    const shortCode = req.params.shortCode;

    db.get('SELECT original_url FROM urls WHERE short_code = ?', [shortCode], (err, row) => {
        if (err) {
            return res.status(500).send('Ошибка базы данных');
        }

        if (row) {
            res.redirect(302, row.original_url);
        } else {
            res.status(404).send(`
                <html>
                <body style="font-family: Arial, sans-serif; text-align: center; margin-top: 50px;">
                    <h1>Ошибка 404</h1>
                    <p>Сокращенный URL "${shortCode}" не найден</p>
                    <a href="/">Вернуться на главную</a>
                </body>
                </html>
            `);
        }
    });
});

app.listen(PORT, () => {
    console.log(`Сервер запущен на http://localhost:${PORT}`);
});