import { supabase } from '@/lib/supabase';
import { ProductFormData } from '../components/forms/ProductForm';
import { EmployeeFormData } from '../components/forms/EmployeeForm';
import { ProjectFormData } from '../components/forms/ProjectForm';
import { WorkshopFormData } from '../components/forms/WorkshopForm';
import { JobFormData } from '../components/forms/JobForm';
import { InternshipFormData } from '../components/forms/InternshipForm';

// ─── File Upload Service ───────────────────────────────────────────────────────

export const uploadFile = async (file: File): Promise<string> => {
  if (!file) throw new Error("No file provided");
  const { supabase } = await import('@/lib/supabase');
  const ext = (file.name || '').split('.').pop()?.toLowerCase() || '';

  // Security Hardening: Whitelist permitted file extensions
  const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'mp4', 'ppt', 'pptx', 'doc', 'docx'];
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw new Error(`File type .${ext} is not allowed. Permitted extensions: ${ALLOWED_EXTENSIONS.join(', ')}`);
  }

  // Security Hardening: Maximum file size cap (50 MB)
  const MAX_FILE_SIZE = 50 * 1024 * 1024;
  if (file.size > MAX_FILE_SIZE) {
    throw new Error("File exceeds the maximum allowed upload size of 50MB.");
  }

  // Clean filename: timestamp + sanitized original name
  const sanitizedName = (file.name || 'doc')
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .substring(0, 30);
  const fileName = `${Date.now()}-${sanitizedName || Math.random().toString(36).substring(7)}.${ext}`;
  
  let mimeType = file.type;
  if (!mimeType || mimeType === 'application/octet-stream') {
    if (ext === 'pdf') mimeType = 'application/pdf';
    else if (ext === 'pptx') mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    else if (ext === 'ppt') mimeType = 'application/vnd.ms-powerpoint';
    else if (ext === 'docx') mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    else if (ext === 'doc') mimeType = 'application/msword';
    else if (ext === 'mp4') mimeType = 'video/mp4';
    else if (ext === 'png') mimeType = 'image/png';
    else if (ext === 'jpg' || ext === 'jpeg') mimeType = 'image/jpeg';
    else if (ext === 'webp') mimeType = 'image/webp';
    else mimeType = 'application/octet-stream';
  }

  // 1. Try public-media bucket first
  let { data, error } = await supabase.storage.from('public-media').upload(fileName, file, { 
    upsert: true, 
    contentType: mimeType 
  });

  // 2. Fallback to application-documents if public-media fails
  if (error) {
    console.warn('public-media upload failed, attempting application-documents fallback...', error);
    const fallbackRes = await supabase.storage.from('application-documents').upload(fileName, file, {
      upsert: true,
      contentType: mimeType
    });
    if (fallbackRes.error) {
      throw new Error(`Upload failed: ${error.message || fallbackRes.error.message}`);
    }
    const { data: fallbackUrl } = supabase.storage.from('application-documents').getPublicUrl(fallbackRes.data.path);
    return fallbackUrl.publicUrl;
  }
  
  const { data: publicUrl } = supabase.storage.from('public-media').getPublicUrl(data.path);
  return publicUrl.publicUrl;
};

// ─── Dashboard Service ─────────────────────────────────────────────────────────

export const dashboardService = {
  async getStats(): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const [orders, revenue, products, workshops] = await Promise.all([
      supabase.from('Order').select('id', { count: 'exact', head: true }),
      supabase.from('Order').select('totalAmount').eq('paymentStatus', 'FULLY_PAID'),
      supabase.from('Product').select('id', { count: 'exact', head: true }),
      supabase.from('Workshop').select('id', { count: 'exact', head: true }),
    ]);
    const totalRev = (revenue.data || []).reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
    return {
      totalOrders: orders.count || 0,
      totalRevenue: totalRev,
      totalProducts: products.count || 0,
      totalWorkshops: workshops.count || 0
    };
  }
};



// ─── Contact Message Service ───────────────────────────────────────────────────

export interface ContactMessageData {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: 'NEW' | 'READ' | 'RESPONDED' | 'ARCHIVED';
  createdAt: string;
}

export const contactMessageService = {
  async create(data: Omit<ContactMessageData, 'id' | 'status' | 'createdAt'>): Promise<ContactMessageData> {
    const { supabase } = await import('@/lib/supabase');
    const insertData = {
      ...data,
      id: crypto.randomUUID(),
      status: 'NEW',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const { error } = await supabase.from('ContactMessage').insert(insertData);
    if (error) throw error;
    await supabase.functions.invoke('send-email', {
      body: {
        to: 'admin@reddixrobotics.com',
        subject: 'New Contact Request: ' + data.subject,
        text: `Name: ${data.name}\nEmail: ${data.email}\nPhone: ${data.phone}\nMessage: ${data.message}`
      }
    });
    return insertData as any;
  },
  async getAll(): Promise<ContactMessageData[]> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('ContactMessage').select('*').order('createdAt', { ascending: false });
    if (error) throw error;
    return data as any;
  },
  async getById(id: string): Promise<ContactMessageData> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('ContactMessage').select('*').eq('id', id).single();
    if (error) throw error;
    return data as any;
  },
  async updateStatus(id: string, status: 'UNREAD' | 'READ' | 'RESOLVED'): Promise<ContactMessageData> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('ContactMessage').update({ status }).eq('id', id).select().single();
    if (error) throw error;
    return data as any;
  },
  async delete(id: string): Promise<void> {
    const { supabase } = await import('@/lib/supabase');
    const { error } = await supabase.from('ContactMessage').delete().eq('id', id);
    if (error) throw error;
  },
  async replyTo(id: string, message: string): Promise<void> {
    const { supabase } = await import('@/lib/supabase');
    const { data: msg } = await supabase.from('ContactMessage').select('email').eq('id', id).single();
    if (msg?.email) {
      await supabase.functions.invoke('send-email', {
        body: { to: msg.email, subject: 'Reply to your contact message', text: message }
      });
      await supabase.from('ContactMessage').update({ status: 'RESOLVED' }).eq('id', id);
    }
  }
};

// ─── Products Service ──────────────────────────────────────────────────────────

export const productService = {
  async getAll(): Promise<ProductFormData[]> {
    const { data, error } = await supabase.from('Product').select('*, ProductImage(*)').order('createdAt', { ascending: false });
    if (error) throw error;
    return (data || []).map((p: any) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      description: p.description,
      price: p.price,
      depositPercentage: p.depositPercentage ?? 20,
      stock: p.stock ?? 10,
      specifications: p.technicalSpecifications 
        ? (Object.keys(p.technicalSpecifications).length === 1 && (p.technicalSpecifications as any).details)
          ? (p.technicalSpecifications as any).details
          : Object.entries(p.technicalSpecifications as any).map(([k, v]) => `${k}: ${v}`).join('\n')
        : '',
      features: Array.isArray(p.features) ? p.features.join('\n') : (p.features || ''),
      images: p.ProductImage?.map((i: any) => i.url) || [],
    }));
  },

  async getById(id: string | number): Promise<ProductFormData | null> {
    const { data: p, error } = await supabase.from('Product').select('*, ProductImage(*)').eq('id', id).single();
    if (error || !p) return null;
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      description: p.description,
      price: p.price,
      depositPercentage: p.depositPercentage ?? 20,
      stock: p.stock ?? 10,
      specifications: p.technicalSpecifications 
        ? (Object.keys(p.technicalSpecifications).length === 1 && (p.technicalSpecifications as any).details)
          ? (p.technicalSpecifications as any).details
          : Object.entries(p.technicalSpecifications as any).map(([k, v]) => `${k}: ${v}`).join('\n')
        : '',
      features: Array.isArray(p.features) ? p.features.join('\n') : (p.features || ''),
      images: p.ProductImage?.map((i: any) => i.url) || [],
    };
  },

  async create(item: Omit<ProductFormData, 'id'>): Promise<ProductFormData> {
    const id = `p_${Date.now()}`;
    let techSpecs: any = {};
    if (item.specifications) {
      try {
        techSpecs = JSON.parse(item.specifications);
      } catch (e) {
        const lines = item.specifications.split('\n');
        lines.forEach((line: string) => {
          const colonIdx = line.indexOf(':');
          if (colonIdx !== -1) {
            const k = line.slice(0, colonIdx).trim();
            const v = line.slice(colonIdx + 1).trim();
            if (k) techSpecs[k] = v;
          } else if (line.trim()) {
            techSpecs[line.trim()] = "Yes";
          }
        });
      }
    }

    const payload = {
      id,
      name: item.name,
      category: item.category,
      description: item.description,
      price: Number(item.price),
      depositPercentage: Number(item.depositPercentage),
      stock: Number(item.stock),
      features: typeof item.features === 'string' ? item.features.split('\n').filter(Boolean) : item.features || [],
      technicalSpecifications: techSpecs,
      availability: true,
      updatedAt: new Date().toISOString(),
    };
    const { data, error } = await supabase.from('Product').insert(payload).select().single();
    if (error) throw error;
    
    if (item.images && item.images.length > 0) {
      const imagePayloads = item.images.map((url: string) => ({
        id: `pi_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        productId: data.id,
        url,
        isPrimary: item.images![0] === url,
        updatedAt: new Date().toISOString()
      }));
      const { error: imgError } = await supabase.from('ProductImage').insert(imagePayloads);
      if (imgError) throw imgError;
    }
    
    return this.getById(data.id) as Promise<ProductFormData>;
  },

  async update(id: string | number, updates: Partial<ProductFormData>): Promise<ProductFormData> {
    const payload: any = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.description !== undefined) payload.description = updates.description;
    if (updates.price !== undefined) payload.price = Number(updates.price);
    if (updates.depositPercentage !== undefined) payload.depositPercentage = Number(updates.depositPercentage);
    if (updates.stock !== undefined) payload.stock = Number(updates.stock);
    if (updates.features !== undefined && typeof updates.features === 'string') {
      payload.features = updates.features.split('\n').filter(Boolean);
    }
    if (updates.specifications !== undefined && typeof updates.specifications === 'string') {
      try {
        payload.technicalSpecifications = JSON.parse(updates.specifications);
      } catch (e) {
        const lines = updates.specifications.split('\n');
        const techSpecs: any = {};
        lines.forEach((line: string) => {
          const colonIdx = line.indexOf(':');
          if (colonIdx !== -1) {
            const k = line.slice(0, colonIdx).trim();
            const v = line.slice(colonIdx + 1).trim();
            if (k) techSpecs[k] = v;
          } else if (line.trim()) {
            techSpecs[line.trim()] = "Yes";
          }
        });
        payload.technicalSpecifications = techSpecs;
      }
    }
    
    if (Object.keys(payload).length > 0) {
      payload.updatedAt = new Date().toISOString();
      const { error } = await supabase.from('Product').update(payload).eq('id', id);
      if (error) throw error;
    }
    
    if (updates.images !== undefined) {
      const { data: existingImages } = await supabase.from('ProductImage').select('*').eq('productId', id);
      const currentUrls = existingImages?.map((img: any) => img.url) || [];
      const newUrls = updates.images || [];
      
      const toDelete = existingImages?.filter((img: any) => !newUrls.includes(img.url)) || [];
      const toAdd = newUrls.filter((url: string) => !currentUrls.includes(url));
      
      if (toDelete.length > 0) {
        await supabase.from('ProductImage').delete().in('id', toDelete.map((img: any) => img.id));
      }
      
      if (toAdd.length > 0) {
        const imagePayloads = toAdd.map((url: string) => ({
          id: `pi_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          productId: id as string,
          url,
          isPrimary: newUrls[0] === url,
          updatedAt: new Date().toISOString()
        }));
        await supabase.from('ProductImage').insert(imagePayloads);
      }
    }

    return this.getById(id) as Promise<ProductFormData>;
  },

  async delete(id: string | number): Promise<void> {
    const { error } = await supabase.from('Product').delete().eq('id', id);
    if (error) throw error;
  }
};


// ─── Employees Service ─────────────────────────────────────────────────────────

export const employeeService = {
  async getAll(): Promise<EmployeeFormData[]> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('Employee').select('*').order('createdAt', { ascending: false });
    if (error) throw error;
    return (data || []).map((e: any) => ({
      id: e.id,
      name: e.name,
      designation: e.position ?? '',           // DB: position
      experience: e.experience ?? 0,
      biography: e.description ?? '',          // DB: description
      profilePhoto: e.profilePhoto ?? '',
      skills: Array.isArray(e.skills) ? e.skills.join(', ') : (e.skills ?? ''),
      linkedinUrl: e.linkedInUrl ?? '',        // DB: linkedInUrl (capital I)
    }));
  },

  async getById(id: string | number): Promise<EmployeeFormData | null> {
    const { supabase } = await import('@/lib/supabase');
    const { data: e, error } = await supabase.from('Employee').select('*').eq('id', id).single();
    if (error) throw error;
    if (!e) return null;
    return {
      id: e.id,
      name: e.name,
      designation: e.position ?? '',           // DB: position
      experience: e.experience ?? 0,
      biography: e.description ?? '',          // DB: description
      profilePhoto: e.profilePhoto ?? '',
      skills: Array.isArray(e.skills) ? e.skills.join(', ') : (e.skills ?? ''),
      linkedinUrl: e.linkedInUrl ?? '',        // DB: linkedInUrl (capital I)
    };
  },

  async create(item: Omit<EmployeeFormData, 'id'>): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const payload: Record<string, any> = {
      name: item.name,
      position: (item as any).designation ?? '',          // form: designation → DB: position
      experience: (item as any).experience ?? 0,
      description: (item as any).biography ?? '',         // form: biography   → DB: description
      linkedInUrl: (item as any).linkedinUrl ?? '',       // form: linkedinUrl → DB: linkedInUrl
      profilePhoto: (item as any).profilePhoto ?? '',
      skills: (typeof item.skills === 'string')
        ? item.skills.split(',').map((s: string) => s.trim()).filter(Boolean)
        : (item.skills ?? []),
    };
    const { data, error } = await supabase.from('Employee').insert(payload).select().single();
    if (error) throw error;
    return data;
  },

  async update(id: string | number, updates: Partial<EmployeeFormData>): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const payload: Record<string, any> = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if ((updates as any).designation !== undefined) payload.position = (updates as any).designation;       // → position
    if ((updates as any).experience !== undefined) payload.experience = (updates as any).experience;
    if ((updates as any).biography !== undefined) payload.description = (updates as any).biography;        // → description
    if ((updates as any).linkedinUrl !== undefined) payload.linkedInUrl = (updates as any).linkedinUrl;   // → linkedInUrl
    if (updates.profilePhoto !== undefined) payload.profilePhoto = updates.profilePhoto;
    if (updates.skills !== undefined) {
      payload.skills = (typeof updates.skills === 'string')
        ? updates.skills.split(',').map((s: string) => s.trim()).filter(Boolean)
        : updates.skills;
    }
    const { data, error } = await supabase.from('Employee').update(payload).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  async delete(id: string | number): Promise<void> {
    const { supabase } = await import('@/lib/supabase');
    const { error } = await supabase.from('Employee').delete().eq('id', id);
    if (error) throw error;
  }
};

// ─── Projects Service ──────────────────────────────────────────────────────────

export const projectService = {
  async getAll(): Promise<ProjectFormData[]> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('Project').select('*').order('createdAt', { ascending: false });
    if (error) throw error;
    return (data || []).map((p: any) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      description: p.description,
      year: p.date ? parseInt(p.date) : new Date().getFullYear(),   // DB: date → form: year
      technologies: Array.isArray(p.technologies) ? p.technologies.join(', ') : (p.technologies ?? ''),
      details: '',  // no matching DB column — display only
    }));
  },
  async getById(id: string | number): Promise<ProjectFormData | null> {
    const { supabase } = await import('@/lib/supabase');
    const { data: p, error } = await supabase.from('Project').select('*').eq('id', id).single();
    if (error) throw error;
    if (!p) return null;
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      description: p.description,
      year: p.date ? parseInt(p.date) : new Date().getFullYear(),
      technologies: Array.isArray(p.technologies) ? p.technologies.join(', ') : (p.technologies ?? ''),
      details: '',
    };
  },
  async create(item: Omit<ProjectFormData, 'id'>): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const payload: Record<string, any> = {
      name: item.name,
      category: item.category,
      description: item.description,
      date: String((item as any).year ?? new Date().getFullYear()),  // form: year → DB: date
      technologies: (typeof item.technologies === 'string')
        ? item.technologies.split(',').map((s: string) => s.trim()).filter(Boolean)
        : (item.technologies ?? []),
      images: [],
      status: 'PUBLISHED',
      updatedAt: new Date().toISOString(),
      // 'details' field has no DB column — intentionally omitted
    };
    const { data, error } = await supabase.from('Project').insert(payload).select().single();
    if (error) throw error;
    return data;
  },
  async update(id: string | number, updates: Partial<ProjectFormData>): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const payload: Record<string, any> = { updatedAt: new Date().toISOString() };
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.description !== undefined) payload.description = updates.description;
    if ((updates as any).year !== undefined) payload.date = String((updates as any).year);
    if (updates.technologies !== undefined) {
      payload.technologies = (typeof updates.technologies === 'string')
        ? updates.technologies.split(',').map((s: string) => s.trim()).filter(Boolean)
        : updates.technologies;
    }
    const { data, error } = await supabase.from('Project').update(payload).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },
  async delete(id: string | number): Promise<void> {
    const { supabase } = await import('@/lib/supabase');
    const { error } = await supabase.from('Project').delete().eq('id', id);
    if (error) throw error;
  }
};



// ─── Workshops Service ─────────────────────────────────────────────────────────

function extractApplyUrlFromWorkshop(w: any): string {
  if (w.applyUrl && typeof w.applyUrl === 'string' && w.applyUrl.trim()) return w.applyUrl.trim();
  if (w.apply_url && typeof w.apply_url === 'string' && w.apply_url.trim()) return w.apply_url.trim();
  if (w.externalUrl && typeof w.externalUrl === 'string') {
    if (w.externalUrl.includes('apply=')) {
      const match = w.externalUrl.match(/[?&]apply=([^&]+)/);
      if (match && match[1]) return decodeURIComponent(match[1]).trim();
    }
    if (w.externalUrl.includes('docs.google.com/forms')) {
      return w.externalUrl.trim();
    }
  }
  return '';
}

export const workshopService = {
  async getAll(): Promise<WorkshopFormData[]> {
    const { data, error } = await supabase.from('Workshop').select('*').order('createdAt', { ascending: false });
    if (error) throw error;
    return (data || []).map((w: any) => ({
      id: w.id,
      title: w.title,
      description: w.description,
      date: w.date ? new Date(w.date).toISOString().split('T')[0] : '',
      duration: w.duration,
      location: w.location,
      posterUrl: w.posterUrl,
      externalUrl: w.externalUrl,
      applyUrl: extractApplyUrlFromWorkshop(w),
      status: w.status,
    }));
  },

  async getById(id: string | number): Promise<WorkshopFormData | null> {
    const { data: w, error } = await supabase.from('Workshop').select('*').eq('id', id).single();
    if (error || !w) return null;
    return {
      id: w.id,
      title: w.title,
      description: w.description,
      date: w.date ? new Date(w.date).toISOString().split('T')[0] : '',
      duration: w.duration,
      location: w.location,
      posterUrl: w.posterUrl,
      externalUrl: w.externalUrl,
      applyUrl: extractApplyUrlFromWorkshop(w),
      status: w.status,
    };
  },

  async create(item: Omit<WorkshopFormData, 'id'>): Promise<WorkshopFormData> {
    const payload: any = {
      id: `w_${Date.now()}`,
      title: item.title,
      description: item.description,
      date: item.date ? new Date(item.date).toISOString() : new Date().toISOString(),
      time: '10:00 AM',
      duration: item.duration,
      location: item.location,
      posterUrl: item.posterUrl,
      externalUrl: item.externalUrl,
      status: item.status || 'PUBLISHED',
      capacity: 50,
      updatedAt: new Date().toISOString(),
    };
    if (item.applyUrl) {
      payload.applyUrl = item.applyUrl;
    }
    let res = await supabase.from('Workshop').insert(payload).select().single();
    if (res.error && (res.error.code === 'PGRST204' || res.error.message?.includes('applyUrl'))) {
      delete payload.applyUrl;
      res = await supabase.from('Workshop').insert(payload).select().single();
    }
    if (res.error) throw res.error;
    return this.getById(res.data.id) as Promise<WorkshopFormData>;
  },

  async update(id: string | number, updates: Partial<WorkshopFormData>): Promise<WorkshopFormData> {
    const payload: any = {};
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.description !== undefined) payload.description = updates.description;
    if (updates.date !== undefined) payload.date = updates.date ? new Date(updates.date).toISOString() : new Date().toISOString();
    if (updates.duration !== undefined) payload.duration = updates.duration;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.location !== undefined) payload.location = updates.location;
    if (updates.posterUrl !== undefined) payload.posterUrl = updates.posterUrl;
    if (updates.externalUrl !== undefined) payload.externalUrl = updates.externalUrl;
    if (updates.applyUrl !== undefined) payload.applyUrl = updates.applyUrl;
    
    if (Object.keys(payload).length > 0) {
      payload.updatedAt = new Date().toISOString();
      const { error } = await supabase.from('Workshop').update(payload).eq('id', id);
      if (error) {
        if (error.code === 'PGRST204' || error.message?.includes('applyUrl')) {
          delete payload.applyUrl;
          const { error: retryError } = await supabase.from('Workshop').update(payload).eq('id', id);
          if (retryError) throw retryError;
        } else {
          throw error;
        }
      }
    }
    return this.getById(id) as Promise<WorkshopFormData>;
  },

  async delete(id: string | number): Promise<void> {
    const { error } = await supabase.from('Workshop').delete().eq('id', id);
    if (error) throw error;
  }
};


// ─── Jobs Service ──────────────────────────────────────────────────────────────

export const jobService = {
  async getAll(): Promise<JobFormData[]> {
    const { data, error } = await supabase.from('Job').select('*').order('createdAt', { ascending: false });
    if (error) throw error;
    return (data || []).map((j: any) => ({
      id: j.id,
      title: j.title,
      department: j.department,
      location: j.location,
      employmentType: j.type,
      experience: j.experienceLevel,
      salary: j.salary || '',
      skills: Array.isArray(j.requirements) ? j.requirements.join(', ') : '',
      description: j.description,
    }));
  },

  async getById(id: string | number): Promise<JobFormData | null> {
    const { data: j, error } = await supabase.from('Job').select('*').eq('id', id).single();
    if (error || !j) return null;
    return {
      id: j.id,
      title: j.title,
      department: j.department,
      location: j.location,
      employmentType: j.type,
      experience: j.experienceLevel,
      salary: j.salary || '',
      skills: Array.isArray(j.requirements) ? j.requirements.join(', ') : '',
      description: j.description,
    };
  },

  async create(item: Omit<JobFormData, 'id'>): Promise<JobFormData> {
    const payload = {
      id: `job_${Date.now()}`,
      title: item.title,
      department: item.department,
      location: item.location,
      type: item.employmentType,
      experienceLevel: item.experience,
      salary: item.salary,
      requirements: item.skills.split(',').map((s: string) => s.trim()).filter(Boolean),
      responsibilities: [],
      description: item.description,
      status: 'PUBLISHED',
      updatedAt: new Date().toISOString(),
    };
    const { data, error } = await supabase.from('Job').insert(payload).select().single();
    if (error) throw error;
    return this.getById(data.id) as Promise<JobFormData>;
  },

  async update(id: string | number, updates: Partial<JobFormData>): Promise<JobFormData> {
    const payload: any = {};
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.department !== undefined) payload.department = updates.department;
    if (updates.location !== undefined) payload.location = updates.location;
    if (updates.employmentType !== undefined) payload.type = updates.employmentType;
    if (updates.experience !== undefined) payload.experienceLevel = updates.experience;
    if (updates.salary !== undefined) payload.salary = updates.salary;
    if (updates.skills !== undefined) {
      payload.requirements = updates.skills.split(',').map((s: string) => s.trim()).filter(Boolean);
    }
    if (updates.description !== undefined) payload.description = updates.description;
    
    if (Object.keys(payload).length > 0) {
      payload.updatedAt = new Date().toISOString();
      const { error } = await supabase.from('Job').update(payload).eq('id', id);
      if (error) throw error;
    }
    return this.getById(id) as Promise<JobFormData>;
  },

  async delete(id: string | number): Promise<void> {
    const { error } = await supabase.from('Job').delete().eq('id', id);
    if (error) throw error;
  }
};


// ─── Journeys Service ──────────────────────────────────────────────────────────

export interface JourneyFormData {
  id?: string;
  year: string;
  title: string;
  description: string;
}

export const journeyService = {
  async getAll(): Promise<any[]> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('Journey').select('*').order('createdAt', { ascending: true });
    if (error) throw error;
    return data;
  },
  async getById(id: string | number): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('Journey').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  async create(item: any): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const payload = { ...item, updatedAt: new Date().toISOString() };
    const { data, error } = await supabase.from('Journey').insert(payload).select().single();
    if (error) throw error;
    return data;
  },
  async update(id: string | number, updates: any): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const payload = { ...updates, updatedAt: new Date().toISOString() };
    const { data, error } = await supabase.from('Journey').update(payload).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },
  async delete(id: string | number): Promise<void> {
    const { supabase } = await import('@/lib/supabase');
    const { error } = await supabase.from('Journey').delete().eq('id', id);
    if (error) throw error;
  }
};

// ─── Upcoming Projects Service ─────────────────────────────────────────────────

export const upcomingProjectService = {
  async getAll(): Promise<any[]> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('UpcomingProject').select('*').order('createdAt', { ascending: false });
    if (error) throw error;
    return data;
  },
  async create(payload: any): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('UpcomingProject').insert(payload).select().single();
    if (error) throw error;
    return data;
  },
  async update(id: string, payload: any): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('UpcomingProject').update(payload).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },
  async delete(id: string): Promise<void> {
    const { supabase } = await import('@/lib/supabase');
    const { error } = await supabase.from('UpcomingProject').delete().eq('id', id);
    if (error) throw error;
  }
};

// ─── Featured Projects Service ─────────────────────────────────────────────────

export interface FeaturedProjectFormData {
  designProcess?: string;
  designDate?: string;
  id?: string;
  title: string;
  description: string;
  imageUrl: string;
  category: string;
  projectUrl?: string;
  status?: string;
}

export const featuredProjectService = {
  async getAll(): Promise<FeaturedProjectFormData[]> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('FeaturedProject').select('*').order('createdAt', { ascending: true });
    if (error) throw error;
    return (data || []).map((p: any) => {
      let description = p.description;
      let designProcess = '';
      let designDate = '';
      try {
        const parsed = JSON.parse(p.description);
        description = parsed.text || p.description;
        designProcess = parsed.designProcess || '';
        designDate = parsed.designDate || '';
      } catch (e) {
      }
      return {
        id: p.id,
        title: p.title,
        description,
        designProcess,
        designDate,
        imageUrl: p.imageUrl,
        category: p.category,
        projectUrl: p.projectUrl,
        status: p.status,
      };
    });
  },
  async create(item: Omit<FeaturedProjectFormData, 'id'>): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const packedDescription = JSON.stringify({
      text: item.description,
      designProcess: item.designProcess || '',
      designDate: item.designDate || ''
    });
    const payload = {
      title: item.title,
      description: packedDescription,
      imageUrl: item.imageUrl,
      category: item.category,
      projectUrl: item.projectUrl,
      status: item.status || 'PUBLISHED'
    };
    const { data, error } = await supabase.from('FeaturedProject').insert(payload).select().single();
    if (error) throw error;
    return data;
  },
  async update(id: string | number, updates: Partial<FeaturedProjectFormData>): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const payload: any = {};
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.imageUrl !== undefined) payload.imageUrl = updates.imageUrl;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.projectUrl !== undefined) payload.projectUrl = updates.projectUrl;
    if (updates.status !== undefined) payload.status = updates.status;
    
    if (updates.description !== undefined || updates.designProcess !== undefined || updates.designDate !== undefined) {
       payload.description = JSON.stringify({
         text: updates.description || '',
         designProcess: updates.designProcess || '',
         designDate: updates.designDate || ''
       });
    }
    
    const { data, error } = await supabase.from('FeaturedProject').update(payload).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },
  async delete(id: string | number): Promise<void> {
    const { supabase } = await import('@/lib/supabase');
    const { error } = await supabase.from('FeaturedProject').delete().eq('id', id);
    if (error) throw error;
  }
};

// ─── Internships Service ───────────────────────────────────────────────────────

export const internshipService = {
  async getAll(): Promise<InternshipFormData[]> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('Internship').select('*').order('createdAt', { ascending: false });
    if (error) throw error;
    return (data || []).map((i: any) => ({
      id: i.id,
      title: i.title,
      company: i.company || '',
      description: i.description,
      department: i.department,
      location: i.location || '',
      duration: i.duration,
      type: i.type || '',
      stipend: i.stipend || '',
      skills: Array.isArray(i.skills) ? i.skills.join(', ') : '',
      requirements: Array.isArray(i.requirements) ? i.requirements.join(', ') : '',
      applicationLink: i.applicationLink || '',
      imageUrl: i.imageUrl || '',
      deadline: i.deadline && !isNaN(new Date(i.deadline).getTime()) ? new Date(i.deadline).toISOString().split('T')[0] : '',
      status: i.status || 'DRAFT'
    }));
  },

  async getById(id: string | number): Promise<InternshipFormData | null> {
    const { supabase } = await import('@/lib/supabase');
    const { data: i, error } = await supabase.from('Internship').select('*').eq('id', id).maybeSingle();
    if (error || !i) return null;
    return {
      id: i.id,
      title: i.title,
      company: i.company || '',
      description: i.description,
      department: i.department,
      location: i.location || '',
      duration: i.duration,
      type: i.type || '',
      stipend: i.stipend || '',
      skills: Array.isArray(i.skills) ? i.skills.join(', ') : '',
      requirements: Array.isArray(i.requirements) ? i.requirements.join(', ') : '',
      applicationLink: i.applicationLink || '',
      imageUrl: i.imageUrl || '',
      deadline: i.deadline && !isNaN(new Date(i.deadline).getTime()) ? new Date(i.deadline).toISOString().split('T')[0] : '',
      status: i.status || 'DRAFT'
    };
  },

  async create(item: Omit<InternshipFormData, 'id'>): Promise<InternshipFormData> {
    const { supabase } = await import('@/lib/supabase');
    const newId = `int_${Date.now()}`;

    let parsedDeadline: string | null = null;
    if (item.deadline && item.deadline.trim()) {
      const d = new Date(item.deadline);
      if (!isNaN(d.getTime())) {
        parsedDeadline = d.toISOString();
      }
    }

    const skillsList = item.skills ? item.skills.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
    const reqsList = item.requirements ? item.requirements.split(',').map((s: string) => s.trim()).filter(Boolean) : [];

    const fullPayload: any = {
      id: newId,
      title: item.title,
      company: item.company || null,
      description: item.description,
      department: item.department,
      location: item.location || null,
      duration: item.duration,
      type: item.type || null,
      stipend: item.stipend || null,
      skills: skillsList,
      requirements: reqsList,
      applicationLink: item.applicationLink || null,
      imageUrl: item.imageUrl || null,
      deadline: parsedDeadline,
      status: item.status || 'PUBLISHED',
      updatedAt: new Date().toISOString(),
    };

    let { error } = await supabase.from('Internship').insert(fullPayload);

    // Schema fallback handling if Supabase DB is missing optional extended columns
    if (error && (
      error.code === 'PGRST204' ||
      error.message?.includes('column') ||
      error.message?.includes('schema cache')
    )) {
      console.warn('[internshipService] Failed to insert with extended schema, attempting fallback:', error.message);
      
      const payloadCopy = { ...fullPayload };
      const optionalCols = ['company', 'location', 'type', 'skills', 'applicationLink', 'imageUrl', 'deadline'];
      
      let matchedCol = false;
      for (const col of optionalCols) {
        if (error.message?.toLowerCase().includes(col.toLowerCase())) {
          delete payloadCopy[col];
          matchedCol = true;
        }
      }

      if (matchedCol) {
        const retryRes = await supabase.from('Internship').insert(payloadCopy);
        error = retryRes.error;
      }

      // If still error, strip all optional columns and combine skills into requirements
      if (error && (
        error.code === 'PGRST204' ||
        error.message?.includes('column') ||
        error.message?.includes('schema cache')
      )) {
        const combinedRequirements = [...reqsList, ...skillsList];
        const basePayload: any = {
          id: newId,
          title: item.title,
          description: item.description,
          department: item.department,
          duration: item.duration,
          stipend: item.stipend || null,
          requirements: combinedRequirements,
          status: item.status || 'PUBLISHED',
          updatedAt: new Date().toISOString(),
        };

        const coreRetry = await supabase.from('Internship').insert(basePayload);
        error = coreRetry.error;
      }
    }

    if (error) throw error;
    const created = await this.getById(newId);
    return created || ({ id: newId, ...item } as InternshipFormData);
  },

  async update(id: string | number, updates: Partial<InternshipFormData>): Promise<InternshipFormData> {
    const { supabase } = await import('@/lib/supabase');
    let parsedDeadline: string | null | undefined = undefined;
    if (updates.deadline !== undefined) {
      if (updates.deadline && updates.deadline.trim()) {
        const d = new Date(updates.deadline);
        parsedDeadline = !isNaN(d.getTime()) ? d.toISOString() : null;
      } else {
        parsedDeadline = null;
      }
    }

    const payload: any = {};
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.company !== undefined) payload.company = updates.company || null;
    if (updates.description !== undefined) payload.description = updates.description;
    if (updates.department !== undefined) payload.department = updates.department;
    if (updates.location !== undefined) payload.location = updates.location || null;
    if (updates.duration !== undefined) payload.duration = updates.duration;
    if (updates.type !== undefined) payload.type = updates.type || null;
    if (updates.stipend !== undefined) payload.stipend = updates.stipend || null;
    if (updates.skills !== undefined) {
      payload.skills = updates.skills ? updates.skills.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
    }
    if (updates.requirements !== undefined) {
      payload.requirements = updates.requirements ? updates.requirements.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
    }
    if (updates.applicationLink !== undefined) payload.applicationLink = updates.applicationLink || null;
    if (updates.imageUrl !== undefined) payload.imageUrl = updates.imageUrl || null;
    if (parsedDeadline !== undefined) payload.deadline = parsedDeadline;
    if (updates.status !== undefined) payload.status = updates.status;

    if (Object.keys(payload).length > 0) {
      payload.updatedAt = new Date().toISOString();
      let { error } = await supabase.from('Internship').update(payload).eq('id', id);

      // Schema fallback handling for update
      if (error && (
        error.code === 'PGRST204' ||
        error.message?.includes('column') ||
        error.message?.includes('schema cache')
      )) {
        console.warn('[internshipService] Update failed with column error, attempting fallback:', error.message);
        const payloadCopy = { ...payload };
        const optionalCols = ['company', 'location', 'type', 'skills', 'applicationLink', 'imageUrl', 'deadline'];
        for (const col of optionalCols) {
          delete payloadCopy[col];
        }
        if (updates.skills !== undefined && payloadCopy.requirements) {
          payloadCopy.requirements = [
            ...(Array.isArray(payload.requirements) ? payload.requirements : []),
            ...(Array.isArray(payload.skills) ? payload.skills : [])
          ];
        }
        if (Object.keys(payloadCopy).length > 0) {
          payloadCopy.updatedAt = new Date().toISOString();
          const retryRes = await supabase.from('Internship').update(payloadCopy).eq('id', id);
          error = retryRes.error;
        }
      }

      if (error) throw error;
    }
    const updated = await this.getById(id);
    return updated || ({ id, ...updates } as InternshipFormData);
  },

  async delete(id: string | number): Promise<void> {
    const { supabase } = await import('@/lib/supabase');
    const { error } = await supabase.from('Internship').delete().eq('id', id);
    if (error) throw error;
  }
};


// ─── Applications & Registrations ──────────────────────────────────────────────

export interface ApplicationData {
  id: string;
  type: 'JOB' | 'INTERNSHIP' | 'GENERAL';
  jobId?: string;
  internshipId?: string;
  name: string;
  email: string;
  phone: string;
  location?: string;
  resumeUrl: string;
  coverLetter?: string;
  status: string;
  createdAt: string;
  interviewDate?: string;
  interviewTime?: string;
  meetingLink?: string;
  job?: { title: string; location?: string };
  internship?: { title: string; location?: string };
}

export interface WorkshopRegistrationData {
  id: string;
  workshopId: string;
  name: string;
  email: string;
  phone: string;
  status: string;
  createdAt: string;
  workshop?: { title: string };
}

function toDbApplicationStatus(status: string): string {
  const s = (status || '').toUpperCase().trim();
  if (s === 'SCHEDULE_INTERVIEW' || s === 'INTERVIEWING' || s === 'INTERVIEW_SCHEDULED') {
    return 'INTERVIEW_SCHEDULED';
  }
  if (s === 'PASS' || s === 'PASSED' || s === 'ACCEPTED' || s === 'OFFERED') {
    return 'OFFERED';
  }
  if (s === 'REJECTED' || s === 'REJECT') {
    return 'REJECTED';
  }
  if (s === 'REVIEWING' || s === 'UNDER_REVIEW') {
    return 'UNDER_REVIEW';
  }
  return 'RECEIVED';
}

export const applicationService = {
  async getAllApplications(): Promise<ApplicationData[]> {
    const { supabase } = await import('@/lib/supabase');
    
    // 1. Attempt relational select with jobs and internships
    let { data, error } = await supabase
      .from('Application')
      .select('*, job:Job(title), internship:Internship(title)')
      .order('createdAt', { ascending: false });

    if (error || !data) {
      console.warn('Direct join on Application failed, attempting standalone lookup fallback:', error?.message);
      const res = await supabase.from('Application').select('*').order('createdAt', { ascending: false });
      if (res.error) throw res.error;
      data = res.data;
    }

    // 2. Fetch Job and Internship title & location dictionary to guarantee accurate titles and location
    try {
      const [jobsRes, internsRes] = await Promise.all([
        supabase.from('Job').select('id, title, location'),
        supabase.from('Internship').select('id, title, location')
      ]);

      const jobsMap = new Map((jobsRes.data || []).map((j: any) => [String(j.id), j]));
      const internsMap = new Map((internsRes.data || []).map((i: any) => [String(i.id), i]));

      data = (data || []).map((app: any) => {
        const jId = String(app.jobId || app.job_id || '');
        const iId = String(app.internshipId || app.internship_id || '');
        const rUrl = app.resumeUrl || app.resume_url || '';
        const jObj = jobsMap.get(jId);
        const iObj = internsMap.get(iId);

        return {
          ...app,
          resumeUrl: rUrl,
          resume_url: rUrl,
          location: app.location || iObj?.location || jObj?.location || 'Hyderabad, Telangana',
          interviewDate: app.interviewDate || app.interview_date || '',
          interviewTime: app.interviewTime || app.interview_time || '',
          meetingLink: app.meetingLink || app.meeting_link || '',
          job: app.job?.title ? app.job : (jObj ? { title: jObj.title, location: jObj.location } : app.job),
          internship: app.internship?.title ? app.internship : (iObj ? { title: iObj.title, location: iObj.location } : app.internship)
        };
      });
    } catch (lookupErr) {
      console.warn('Failed to populate opportunity titles dictionary:', lookupErr);
    }

    return data as any;
  },
  async updateApplicationStatus(id: string, status: string, metadata?: { interviewDate?: string; interviewTime?: string; meetingLink?: string; notes?: string }): Promise<ApplicationData> {
    const { supabase } = await import('@/lib/supabase');
    const dbStatus = toDbApplicationStatus(status);
    const payload: any = { status: dbStatus, updatedAt: new Date().toISOString() };
    if (metadata?.interviewDate) {
      payload.interviewDate = metadata.interviewDate;
      payload.interview_date = metadata.interviewDate;
    }
    if (metadata?.interviewTime) {
      payload.interviewTime = metadata.interviewTime;
      payload.interview_time = metadata.interviewTime;
    }
    if (metadata?.meetingLink) {
      payload.meetingLink = metadata.meetingLink;
      payload.meeting_link = metadata.meetingLink;
    }

    let res = await supabase.from('Application').update(payload).eq('id', id).select().single();
    if (res.error && (res.error.code === 'PGRST204' || res.error.message?.includes('column') || res.error.message?.includes('interview'))) {
      // Retry with minimal status update if extra columns don't exist in DB schema
      res = await supabase.from('Application').update({ status: dbStatus }).eq('id', id).select().single();
    }

    // Secondary fallback: if database enum uses original literal status
    if (res.error && res.error.code === '22P02') {
      res = await supabase.from('Application').update({ status }).eq('id', id).select().single();
    }

    if (res.error) throw res.error;
    return res.data as any;
  },
  async getAllWorkshopRegistrations(): Promise<WorkshopRegistrationData[]> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('WorkshopRegistration').select('*, workshop:Workshop(title)').order('createdAt', { ascending: false });
    if (error) throw error;
    return data as any;
  },
  async updateWorkshopRegistrationStatus(id: string, status: string): Promise<WorkshopRegistrationData> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('WorkshopRegistration').update({ status }).eq('id', id).select().single();
    if (error) throw error;
    return data as any;
  }
};

// ─── Orders Service ────────────────────────────────────────────────────────────

export const orderService = {
  async getAll(): Promise<any[]> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('Order').select('*, customer:User(name, email), items:OrderItem(*, product:Product(*)), shipment:Shipment(*)').order('createdAt', { ascending: false });
    if (error) throw error;
    return data;
  },
  async getById(id: string): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('Order').select('*, customer:User(name, email), items:OrderItem(*, product:Product(*)), shipment:Shipment(*), payment:Payment(*)').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  async updateStatus(id: string, status: string): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('Order').update({ status }).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },
  async createShipment(id: string, payload: any): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const { data: res, error } = await supabase.functions.invoke('shiprocket-api', {
      body: { action: 'create_shipment', orderId: id, payload }
    });
    if (error) throw error;
    return res;
  },
  async updateShipment(id: string, payload: any): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const { data: res, error } = await supabase.functions.invoke('shiprocket-api', {
      body: { action: 'generate_awb', orderId: id, payload }
    });
    if (error) throw error;
    return res;
  }
};

// ─── Payments Service ──────────────────────────────────────────────────────────

export const paymentService = {
  async getAll(): Promise<any[]> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('Payment').select('*, order:Order(orderNumber, customerId)').order('createdAt', { ascending: false });
    if (error) throw error;
    return data;
  },
  async getById(id: string): Promise<any> {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase.from('Payment').select('*, order:Order(*)').eq('id', id).single();
    if (error) throw error;
    return data;
  }
};












