import dotenv from 'dotenv';

dotenv.config();

// Imported after dotenv so the settings can be checked.
const { createApp } = await import('./src/app.js');

const port = process.env.PORT || 5000;
createApp().listen(port, () => {
    console.log(`Server is running on port ${port}`);
});
