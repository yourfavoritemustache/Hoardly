package io.raindrop.raindropio.reminders

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Handler
import android.os.Looper
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.facebook.react.jstasks.HeadlessJsTaskEventListener

// The periodic background sync: runs the JS task ReminderSync (src/index.js), so Reminders set on the web or in the
// extension are scheduled while Hoardly is closed. Android runs it at most every 15 minutes, online, when it sees fit.
class ReminderSyncJob : JobService() {
    companion object {
        // The app's only job: any id unique within it
        private const val JOB_ID = 1

        // Once: Android keeps the job across restarts (setPersisted)
        fun ensureScheduled(context: Context) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            if (jobs.getPendingJob(JOB_ID) != null) return
            jobs.schedule(
                JobInfo.Builder(JOB_ID, ComponentName(context, ReminderSyncJob::class.java))
                    .setPeriodic(15 * 60 * 1000L)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .build()
            )
        }
    }

    // Main thread only, like every callback here
    private var finished = false
    private val timer = Handler(Looper.getMainLooper())

    private fun finish(params: JobParameters) {
        if (finished) return
        finished = true
        timer.removeCallbacksAndMessages(null)
        jobFinished(params, false)
    }

    override fun onStartJob(params: JobParameters): Boolean {
        val host = (application as ReactApplication).reactHost ?: return false
        finished = false
        // If React never starts (or the task never ends), the job still ends; the next period tries again
        timer.postDelayed({ finish(params) }, 90_000)
        val context = host.currentReactContext
        if (context != null) runTask(context, params)
        else {
            host.addReactInstanceEventListener(object : ReactInstanceEventListener {
                override fun onReactContextInitialized(context: ReactContext) {
                    host.removeReactInstanceEventListener(this)
                    UiThreadUtil.runOnUiThread { runTask(context, params) }
                }
            })
            host.start()
        }
        return true
    }

    private fun runTask(context: ReactContext, params: JobParameters) {
        if (finished) return
        val tasks = HeadlessJsTaskContext.getInstance(context)
        var taskId = -1
        tasks.addTaskEventListener(object : HeadlessJsTaskEventListener {
            override fun onHeadlessJsTaskStart(id: Int) {}
            override fun onHeadlessJsTaskFinish(id: Int) {
                if (id != taskId) return
                tasks.removeTaskEventListener(this)
                finish(params)
            }
        })
        taskId = tasks.startTask(HeadlessJsTaskConfig("ReminderSync", Arguments.createMap(), 60_000, true))
    }

    // Android stopped it: the next period tries again
    override fun onStopJob(params: JobParameters): Boolean {
        finished = true
        timer.removeCallbacksAndMessages(null)
        return false
    }
}
