// Videos and snapshots live in a private Supabase Storage bucket, so the backend and
// the AI engine can both reach them and they survive a redeploy. The local uploads/
// folder is only a scratch copy, plus files saved before storage was added.
import fs from 'fs';
import path from 'path';

export const BUCKET = 'media';

export function makeStorage(supabase, dir = 'uploads') {
    const bucket = () => supabase.storage.from(BUCKET);

    return {
        async saveVideo(name, localPath, type) {
            const file = await fs.openAsBlob(localPath, { type });
            const { error } = await bucket().upload(`videos/${name}`, file, { contentType: type });
            if (error) throw error;
        },

        async removeVideo(name) {
            const { error } = await bucket().remove([`videos/${name}`]);
            if (error) throw error;
        },

        async saveSnapshot(name, buffer) {
            const { error } = await bucket().upload(`snapshots/${name}`, buffer, { contentType: 'image/jpeg' });
            if (error) throw error;
            await fs.promises.mkdir(dir, { recursive: true });
            await fs.promises.writeFile(path.join(dir, name), buffer);
        },

        /** Path of a local copy of the snapshot, fetching it if needed. Null if it does not exist. */
        async localSnapshot(name) {
            const local = path.join(dir, name);
            if (fs.existsSync(local)) return local;
            const { data, error } = await bucket().download(`snapshots/${name}`);
            if (error) return null;
            await fs.promises.mkdir(dir, { recursive: true });
            await fs.promises.writeFile(local, Buffer.from(await data.arrayBuffer()));
            return local;
        },
    };
}
