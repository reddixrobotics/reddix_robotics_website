import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

function getCorsHeaders(req: Request) {
  const origin = req.headers.get('Origin') ?? ''
  const allowedOrigins = [
    'https://reddixrobotics.com',
    'https://www.reddixrobotics.com',
    'http://localhost:5173',
    'http://localhost:3000',
  ]
  const isAllowed = allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')
  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : 'https://reddixrobotics.com',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
}

function jsonResponse(body: Record<string, unknown>, status: number, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

async function findUserByEmail(supabaseAdmin: any, targetEmail: string) {
  const normalized = targetEmail.trim().toLowerCase()
  const perPage = 1000
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage })
    if (error) throw error
    const users = data?.users ?? []
    const match = users.find((u: any) => typeof u.email === 'string' && u.email.trim().toLowerCase() === normalized)
    if (match) return match
    if (users.length < perPage) break
  }
  return null
}

function isAlreadyRegisteredError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase()
  const code = String(err?.code || '').toLowerCase()
  return (
    err?.status === 422 ||
    code === 'email_exists' ||
    code === 'user_already_exists' ||
    msg.includes('already registered') ||
    msg.includes('already exists') ||
    msg.includes('already been registered')
  )
}

serve(async (req) => {
  const cors = getCorsHeaders(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader || !/^Bearer\s+/i.test(authHeader)) {
      return jsonResponse({ error: 'Missing Authorization header' }, 401, cors)
    }
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!token) {
      return jsonResponse({ error: 'Empty bearer token' }, 401, cors)
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token)
    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized: Invalid or expired session token' }, 401, cors)
    }

    let role = (user.app_metadata?.role as string | undefined)?.toUpperCase()
    if (role !== 'SUPER_ADMIN' && role !== 'ADMIN' && user.email) {
      const { data: adminRecord } = await supabaseAdmin
        .from('Admin')
        .select('role')
        .ilike('email', user.email)
        .maybeSingle()
      if (adminRecord?.role) {
        role = String(adminRecord.role).toUpperCase()
      }
    }

    if (role !== 'SUPER_ADMIN' && role !== 'ADMIN') {
      return jsonResponse({ error: 'Forbidden: Requires ADMIN privileges' }, 403, cors)
    }

    const body = await req.json()
    const { action, email, password, courseId, batchName, userId, enrollmentId } = body
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''

    // Handle student deletion from database and LMS
    if (action === 'delete') {
      let targetUserId = userId

      if (!targetUserId && enrollmentId) {
        const { data: enr } = await supabaseAdmin
          .from('Enrollment')
          .select('user_id')
          .eq('id', enrollmentId)
          .maybeSingle()
        if (enr?.user_id) targetUserId = enr.user_id
      }

      if (!targetUserId && normalizedEmail) {
        const found = await findUserByEmail(supabaseAdmin, normalizedEmail)
        if (found) targetUserId = found.id
      }

      // Delete from Enrollment table
      if (enrollmentId) {
        await supabaseAdmin.from('Enrollment').delete().eq('id', enrollmentId)
      }

      if (targetUserId) {
        // Safety check: Never delete a SUPER_ADMIN or ADMIN account
        const { data: targetUser } = await supabaseAdmin.auth.admin.getUserById(targetUserId)
        const targetRole = targetUser?.user?.app_metadata?.role
        if (targetRole !== 'SUPER_ADMIN' && targetRole !== 'ADMIN') {
          await supabaseAdmin.from('Enrollment').delete().eq('user_id', targetUserId)
          await supabaseAdmin.from('User').delete().eq('id', targetUserId)
          await supabaseAdmin.auth.admin.deleteUser(targetUserId)
        }
      }

      return jsonResponse({ success: true, message: 'Student and credentials deleted from database' }, 200, cors)
    }

    if (!normalizedEmail || !password) {
      return jsonResponse({ error: 'Missing required credentials: email, password' }, 400, cors)
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return jsonResponse({ error: 'Invalid student email address format' }, 400, cors)
    }

    if (typeof password !== 'string' || password.length < 6) {
      return jsonResponse({ error: 'Password must be at least 6 characters long' }, 400, cors)
    }

    const targetBatch = batchName ? String(batchName).trim() : 'Batch 1'

    // 1. Create or retrieve the secure student login
    let targetUserId = ''
    const { data: newAuthUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      app_metadata: { role: 'STUDENT', is_student: true, batch_name: targetBatch },
      user_metadata: { role: 'STUDENT', is_student: true, batch_name: targetBatch },
    })

    if (createError) {
      // If student already exists, find their ID across all pages and update password and batch
      if (isAlreadyRegisteredError(createError)) {
        const existing = await findUserByEmail(supabaseAdmin, normalizedEmail)
        if (!existing) throw createError

        const existingRole = String(existing.app_metadata?.role || '').toUpperCase()
        if (existingRole === 'SUPER_ADMIN' || existingRole === 'ADMIN') {
          return jsonResponse(
            { error: 'Cannot provision an admin account as a student.' },
            409,
            cors
          )
        }

        targetUserId = existing.id
        const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(existing.id, {
          password,
          email_confirm: true,
          app_metadata: { role: 'STUDENT', is_student: true, batch_name: targetBatch },
          user_metadata: { role: 'STUDENT', is_student: true, batch_name: targetBatch },
        })
        if (updateErr) throw updateErr
      } else {
        throw createError
      }
    } else {
      targetUserId = newAuthUser.user.id
    }

    const { data: existingEnr, error: enrLookupError } = await supabaseAdmin
      .from('Enrollment')
      .select('id')
      .eq('user_id', targetUserId)

    if (enrLookupError) throw enrLookupError

    if (existingEnr && existingEnr.length > 0) {
      const { error: enrollUpdateError } = await supabaseAdmin
        .from('Enrollment')
        .update({
          course_id: courseId || null,
          batch_name: targetBatch,
          status: 'ACTIVE',
        })
        .eq('user_id', targetUserId)
      if (enrollUpdateError) throw enrollUpdateError
    } else {
      const { error: enrollError } = await supabaseAdmin.from('Enrollment').insert({
        user_id: targetUserId,
        course_id: courseId || null,
        batch_name: targetBatch,
        status: 'ACTIVE',
      })
      if (enrollError) throw enrollError
    }

    return jsonResponse({ success: true, userId: targetUserId }, 200, cors)
  } catch (error: any) {
    return jsonResponse({ error: error?.message || 'Provisioning failed' }, 400, cors)
  }
})
