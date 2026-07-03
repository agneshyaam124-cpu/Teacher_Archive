class ResourceService {
    constructor(db) {
        this.db = db;
    }

    async addResource(data) {
        const resource = {
            ...data,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        return await this.db.add('resources', resource);
    }

    async getResources(periodId) {
        const resources = await this.db.getByIndex('resources', 'periodId', periodId);
        // 최신순 정렬
        return resources.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
}

// 전역 인스턴스
if (typeof window !== 'undefined') {
    // db is globally available from db.js
    window.resourceService = new ResourceService(typeof db !== 'undefined' ? db : null);
}
