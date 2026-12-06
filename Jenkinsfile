
pipeline {
    agent any

    tools {
        nodejs 'NodeJS-22'
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                dir('backend') {
                    sh 'npm ci'
                }
            }
        }

        stage('Run Unit Tests') {
            steps {
                dir('backend') {
                    sh 'npm test -- --coverage'
                }
            }
        }

        stage('Trivy Filesystem Scan') {
            steps {
                sh '''
                    trivy fs \
                    --scanners vuln,misconfig,secret \
                    --severity HIGH,CRITICAL \
                    --exit-code 1 \
                    .
                '''
            }
        }

        stage('Build Information') {
            steps {
                sh 'git log -1 --oneline'
                echo 'TaskFlow CI pipeline completed!'
            }
        }
    }

    post {
        success {
            echo 'CI pipeline successful!'
        }

        failure {
            echo 'CI pipeline failed. Check console output.'
        }

        always {
            echo 'TaskFlow CI pipeline execution finished.'
        }
    }
}
